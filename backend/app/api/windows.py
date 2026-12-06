"""Okienka współdzielenia i dołączanie z inicjatywy potrzebującego (contract: /api/windows, /join).

Wariant pośredni ustalony z zespołem: pokazujemy **czynności**, nie profile. Lista okienek to otwarte
plany innych osób w społeczności (publiczny punkt, czas, co udostępniają), a każde „Dołącz” liczy
silnik na aktualnych rezerwacjach. Nie ma tu ocen, rankingów osób ani niczego do kupienia.

Zgoda zawsze obustronna (§4.4 pkt 5, §7):
- prośba o dołączenie = przypisanie, w którym potrzebujący już się zgodził (``requester_decision:
  ACCEPTED``), a gospodarz jeszcze nie (``host_decision: PENDING``);
- gospodarz przyjmuje zwykłym ``POST /api/assignments/{id}/accept``. Silnik przelicza wtedy okno
  na aktualnych rezerwacjach; jeśli termin się przesunął, potrzebujący musi zgodzić się ponownie.

Czas tylko z ``clock.now()``. Podgląd (``dry_run``) niczego nie zapisuje.
"""

from __future__ import annotations

import json
import secrets
import sqlite3
from dataclasses import replace
from datetime import datetime

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app import clock, db
from app.api import matching, serialize
from app.api.deps import Actor, Conn
from app.api.errors import ApiError, not_found, validation_error, version_conflict
from app.api.fusions import NEED_RESERVED_MESSAGE, PLAN_EXPIRED_MESSAGE
from app.api.validation import Fields
from app.db import store
from app.engine.cluster import builder_for, join_option
from app.engine.constraints import ReasonCode, Violation
from app.engine.fusion import need_window
from app.engine.model import Mode, Need, NeedStatus, Option, Plan, PlanStatus, User, World

router = APIRouter(tags=["windows"])

ACTIVE = (*serialize.PENDING, "CONFIRMED")
OWN_PLAN_MESSAGE = "To Twój własny plan."
DRAFT_ID = "need_draft"


class JoinDraft(BaseModel):
    """Potrzeba wpisana wprost przy okienku. Pola miejsca i czasu mają domyślne wartości z planu."""

    title: str
    capability_tag: str
    service_minutes: int
    earliest_at: str | None = None
    deadline_at: str | None = None
    service_place_id: str | None = None  # Along: punkt na trasie, Together: zawsze punkt planu
    handover_place_id: str | None = None  # Along: domyślnie ostatni punkt trasy
    estimated_cost_grosz: int = 0
    max_cost_grosz: int = 0


class JoinBody(BaseModel):
    plan_version: int
    need_id: str | None = None
    need: JoinDraft | None = None
    dry_run: bool = False


# --- Wspólne -------------------------------------------------------------------------------------


def _free(plan: Plan, world: World) -> dict:
    reserved = world.active_reservations(plan_id=plan.id)
    return {
        "free_minutes": max(0, plan.extra_budget_minutes - sum(r.extra_minutes for r in reserved)),
        "spots_left": max(0, plan.max_requests - len(reserved)),
        # Same godziny zajętych okien, bez nazwisk: wystarczą do osi czasu.
        "taken": [
            {"start_at": serialize.iso(r.start_at), "end_at": serialize.iso(r.end_at)}
            for r in sorted(reserved, key=lambda r: (r.start_at, r.id))
        ],
    }


def _status(row: sqlite3.Row, plan: Plan, now: datetime) -> str:
    return serialize.assignment_status(row, plan, now)


def _check(plan: Plan, need: Need, world: World, now: datetime, builder, stored=None) -> dict:
    """Ocena silnika dla jednej potrzeby w tym planie, teraz."""
    option, violation = join_option(plan, need, world, now, builder)
    if violation is not None or option is None:
        return {
            "fits": False,
            "code": violation.code.value if violation else ReasonCode.TIME_WINDOW.value,
            "reason": violation.reason if violation else "Nie da się ułożyć terminu.",
            "start_at": None,
            "end_at": None,
            "extra_minutes": None,
            "moved": False,
        }
    start_at, end_at = need_window(option, need.id)
    moved = stored is not None and (start_at, end_at) != stored
    return {
        "fits": True,
        "code": None,
        "reason": None,
        "start_at": serialize.iso(start_at),
        "end_at": serialize.iso(end_at),
        "extra_minutes": option.delta_minutes,
        "moved": moved,
    }


# --- GET /api/windows ----------------------------------------------------------------------------


@router.get("/windows")
def windows(actor: Actor, conn: Conn, mode: Mode | None = None) -> dict:
    """Okienka innych (do dołączenia) i moje (prośby z żywą oceną silnika), w jednym trybie."""
    now = clock.now()
    world = store.load_world(conn, actor.community_id)
    graph = store.load_graph(conn)
    my_needs = [
        need
        for need in store.list_needs(conn, actor.community_id, (NeedStatus.OPEN,))
        if need.requester_id == actor.id and need.deadline_at > now
    ]
    others, mine = [], []
    for plan in store.list_plans(conn, actor.community_id, (PlanStatus.OPEN,)):
        if mode is not None and plan.mode is not mode:
            continue
        builder = builder_for(plan, graph)
        rows = store.list_plan_assignments(conn, plan.id)
        if plan.host_id == actor.id:
            if plan.window_end_at > now:
                mine.append(_mine(conn, plan, rows, world, now, builder))
        elif now < plan.accept_until and not world.is_blocked(plan.host_id, actor.id):
            others.append(_other(conn, plan, rows, my_needs, world, now, builder, actor))
    # Najpierw okienka, w których silnik znalazł Twoją potrzebę, potem po czasie startu.
    others.sort(key=lambda w: (not w["suggestions"], w["plan"]["start_at"], w["plan"]["id"]))
    return {"mode": mode.value if mode else None, "windows": others, "mine": mine}


def _other(conn, plan: Plan, rows, my_needs, world: World, now: datetime, builder, actor: User) -> dict:
    suggestions = []
    for need in my_needs:
        if not matching.concerns(plan, need, world, now):
            continue
        option, violation = join_option(plan, need, world, now, builder)
        if option is not None and violation is None:
            suggestions.append(
                {"need": serialize.need_json(need, world, now), "option": _option(option, need, world, now)}
            )
    my_request = None
    for row in rows:
        need = store.get_need(conn, row["need_id"])
        if need.requester_id == actor.id and _status(row, plan, now) in ACTIVE:
            my_request = serialize.assignment_json(row, plan, need, world, now)
    return {
        "plan": serialize.plan_json(plan, world, now),
        **_free(plan, world),
        "suggestions": suggestions,
        "my_request": my_request,
    }


def _mine(conn, plan: Plan, rows, world: World, now: datetime, builder) -> dict:
    requests, assignments = [], []
    for row in rows:
        status = _status(row, plan, now)
        need = store.get_need(conn, row["need_id"])
        body = serialize.assignment_json(row, plan, need, world, now)
        if status in serialize.PENDING and row["host_decision"] == "PENDING":
            stored = (clock.parse_iso(row["proposed_start_at"]), clock.parse_iso(row["proposed_end_at"]))
            requests.append({"assignment": body, "check": _check(plan, need, world, now, builder, stored)})
        elif status in (*serialize.PENDING, "CONFIRMED", "COMPLETED"):
            assignments.append(body)
    return {
        "plan": serialize.plan_json(plan, world, now),
        **_free(plan, world),
        "requests": requests,
        "assignments": assignments,
    }


def _option(option: Option, need: Need, world: World, now: datetime) -> dict:
    return serialize.option_json(option, {need.id: need}, world, now)


# --- POST /api/plans/{plan_id}/join --------------------------------------------------------------


def _draft_need(draft: JoinDraft, plan: Plan, actor: User, conn, now: datetime) -> Need:
    fields = Fields()
    title = fields.text("need.title", draft.title, "Napisz, co chcesz zrobić albo załatwić.")
    tags = {cap.tag for cap in plan.capabilities}
    fields.check(
        draft.capability_tag in tags,
        "need.capability_tag",
        "Wybierz, z czego w tym planie chcesz skorzystać.",
    )
    fields.between("need.service_minutes", draft.service_minutes, 1, 240, "Od 1 do 240 minut.")
    fields.between("need.estimated_cost_grosz", draft.estimated_cost_grosz, 0, 100_000, "Od 0 do 1000 zł.")
    fields.between("need.max_cost_grosz", draft.max_cost_grosz, 0, 100_000, "Od 0 do 1000 zł.")
    fields.check(
        draft.estimated_cost_grosz <= draft.max_cost_grosz,
        "need.estimated_cost_grosz",
        "Szacowany koszt przekracza Twój limit.",
    )
    if plan.mode is Mode.TOGETHER:
        service, handover = plan.place_ids[0], None
        earliest, deadline = plan.base_end_at, plan.window_end_at
    else:
        service = draft.service_place_id
        handover = draft.handover_place_id or plan.place_ids[-1]
        fields.check(
            service in plan.allowed_place_ids, "need.service_place_id", "Wybierz punkt z trasy tej osoby."
        )
        fields.check(
            handover in plan.allowed_place_ids, "need.handover_place_id", "Wybierz punkt z trasy tej osoby."
        )
        earliest, deadline = max(now, plan.start_at), plan.window_end_at
    earliest = fields.time("need.earliest_at", draft.earliest_at) or earliest
    deadline = fields.time("need.deadline_at", draft.deadline_at) or deadline
    fields.check(deadline > earliest, "need.deadline_at", "Termin musi być po „od kiedy”.")
    fields.check(deadline > now, "need.deadline_at", "Ten termin już minął.")
    fields.raise_if_any()
    return Need(
        id=f"need_{secrets.token_hex(4)}",
        requester_id=actor.id,
        community_id=actor.community_id,
        title=title,
        required_tags=frozenset({draft.capability_tag}),
        allowed_modes=frozenset({plan.mode}),
        service_place_id=service,
        handover_place_id=handover,
        earliest_at=earliest,
        deadline_at=deadline,
        service_minutes=draft.service_minutes,
        estimated_cost_grosz=draft.estimated_cost_grosz,
        max_cost_grosz=draft.max_cost_grosz,
    )


def _not_feasible(violation: Violation | None) -> ApiError:
    if violation is not None and violation.code is ReasonCode.PLAN_EXPIRED:
        return ApiError(409, "PLAN_EXPIRED", PLAN_EXPIRED_MESSAGE)
    if violation is not None and violation.code is ReasonCode.NEED_RESERVED:
        return ApiError(409, "NEED_RESERVED", NEED_RESERVED_MESSAGE)
    reason = violation.reason if violation else "Nie da się ułożyć terminu."
    code = violation.code.value if violation else ReasonCode.TIME_WINDOW.value
    return ApiError(409, "NOT_FEASIBLE", reason, {"code": code})


@router.post("/plans/{plan_id}/join", status_code=201)
def join(plan_id: str, body: JoinBody, actor: Actor, conn: Conn):
    now = clock.now()
    with db.transaction(conn):
        plan = store.get_plan(conn, plan_id)
        if plan is None or plan.community_id != actor.community_id:
            raise not_found("Nie ma takiego planu.")
        world = store.load_world(conn, plan.community_id)
        if world.is_blocked(plan.host_id, actor.id):
            raise not_found("Nie ma takiego planu.")  # blokada bez ujawniania, kto kogo (T13)
        if plan.host_id == actor.id:
            raise ApiError(409, "OWN_PLAN", OWN_PLAN_MESSAGE)
        if body.plan_version != plan.version:
            raise version_conflict(plan.version)
        if (body.need_id is None) == (body.need is None):
            raise validation_error({"need": "Wybierz swoją potrzebę albo opisz, czego potrzebujesz."})

        if body.need_id is not None:
            need = store.get_need(conn, body.need_id)
            if need is None or need.community_id != actor.community_id or need.requester_id != actor.id:
                raise validation_error({"need_id": "Wybierz jedną ze swoich potrzeb."})
            if need.status is not NeedStatus.OPEN:
                if need.status is NeedStatus.RESERVED:
                    raise ApiError(409, "NEED_RESERVED", NEED_RESERVED_MESSAGE)
                raise validation_error({"need_id": "Ta potrzeba jest już zamknięta."})
        else:
            need = _draft_need(body.need, plan, actor, conn, now)
            if body.dry_run:
                need = replace(need, id=DRAFT_ID)

        # Idempotencja: aktywna prośba albo propozycja tej osoby w tym planie wraca bez zmian.
        rows = store.list_plan_assignments(conn, plan.id)
        for row in rows:
            other = store.get_need(conn, row["need_id"])
            if other.requester_id == actor.id and serialize.assignment_status(row, plan, now) in ACTIVE:
                if body.dry_run:
                    break
                return JSONResponse(
                    {
                        "assignment": serialize.assignment_json(row, plan, other, world, now),
                        "need": serialize.need_json(other, world, now),
                    },
                    status_code=200,
                )

        builder = builder_for(plan, store.load_graph(conn))
        option, violation = join_option(plan, need, world, now, builder)
        if body.dry_run:
            preview = _check(plan, need, world, now, builder)
            preview["option"] = _option(option, need, world, now) if preview["fits"] else None
            return JSONResponse({"preview": preview}, status_code=200)
        if violation is not None or option is None:
            raise _not_feasible(violation)

        if body.need is not None:
            store.insert_need(conn, need)
        start_at, end_at = need_window(option, need.id)
        fusion_id = f"fusion_{secrets.token_hex(4)}"
        store.insert_fusion(
            conn,
            {
                "id": fusion_id,
                "plan_id": plan.id,
                "plan_version": plan.version,
                "delta_minutes": option.delta_minutes,
                "proposed_schedule": json.dumps(
                    [
                        {
                            "kind": s.kind.value,
                            "place_id": s.place_id,
                            "start_at": clock.to_iso(s.start_at),
                            "end_at": clock.to_iso(s.end_at),
                            "label": s.label,
                            "need_ids": list(s.need_ids),
                        }
                        for s in option.steps
                    ],
                    ensure_ascii=False,
                ),
                "status": "PROPOSED",
                "created_at": clock.to_iso(now),
            },
        )
        assignment_id = f"asg_{secrets.token_hex(4)}"
        store.insert_assignment(
            conn,
            {
                "id": assignment_id,
                "fusion_id": fusion_id,
                "plan_id": plan.id,
                "need_id": need.id,
                "need_version": need.version,
                "status": "PARTIALLY_ACCEPTED",  # prośba = zgoda potrzebującego
                "host_decision": "PENDING",
                "requester_decision": "ACCEPTED",
                "proposed_start_at": clock.to_iso(start_at),
                "proposed_end_at": clock.to_iso(end_at),
                "extra_minutes": option.delta_minutes,
                "estimated_cost_grosz": need.estimated_cost_grosz,
                "version": 1,
            },
        )
        store.set_fusion_status(conn, fusion_id)
        row = store.get_assignment(conn, assignment_id)
    return {
        "assignment": serialize.assignment_json(row, plan, need, world, now),
        "need": serialize.need_json(need, world, now),
    }
