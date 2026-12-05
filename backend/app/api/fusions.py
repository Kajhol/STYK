"""POST /api/fusions: gospodarz wybiera paczkę potrzeb i tym samym ją akceptuje (contract, §7).

Wszystko w jednej transakcji: wersja planu, TTL na czasie serwera, ponowne policzenie paczki
przez silnik na aktualnych rezerwacjach. Każda potrzeba dostaje osobne przypisanie z własnym
oknem i udziałem w delcie (suma udziałów = delta paczki).
"""

from __future__ import annotations

import json
import secrets
from dataclasses import replace

from fastapi import APIRouter
from pydantic import BaseModel

from app import clock, db
from app.api import serialize
from app.api.deps import Actor, Conn
from app.api.errors import ApiError, forbidden, not_found, validation_error, version_conflict
from app.api.plans import BUDGET_MESSAGE, MAX_BUDGET
from app.api.validation import Fields
from app.db import store
from app.engine.cluster import MAX_CANDIDATES, builder_for, evaluate
from app.engine.constraints import ReasonCode, check_need
from app.engine.fusion import need_window, split_delta
from app.engine.model import NeedStatus, PlanStatus

router = APIRouter(prefix="/fusions", tags=["fusions"])

PLAN_EXPIRED_MESSAGE = "Czas na dołączenie minął. Potrzeba wraca do puli."
NEED_RESERVED_MESSAGE = "Ta potrzeba ma już potwierdzoną fuzję."


class FusionCreate(BaseModel):
    plan_id: str
    plan_version: int
    need_ids: list[str]
    extra_budget_minutes: int | None = None


@router.post("", status_code=201)
def create_fusion(body: FusionCreate, actor: Actor, conn: Conn) -> dict:
    now = clock.now()
    with db.transaction(conn):
        plan = store.get_plan(conn, body.plan_id)
        if plan is None or plan.community_id != actor.community_id:
            raise not_found("Nie ma takiego planu.")
        if plan.host_id != actor.id:
            raise forbidden("Paczkę wybiera tylko autor planu.")
        if body.plan_version != plan.version:
            raise version_conflict(plan.version)
        if plan.status is not PlanStatus.OPEN or now >= plan.accept_until:
            raise ApiError(409, "PLAN_EXPIRED", PLAN_EXPIRED_MESSAGE)

        fields = Fields()
        need_ids = sorted(set(body.need_ids))
        fields.check(0 < len(need_ids) <= MAX_CANDIDATES, "need_ids", "Wybierz od 1 do 8 potrzeb.")
        fields.between("extra_budget_minutes", body.extra_budget_minutes, 0, MAX_BUDGET, BUDGET_MESSAGE)
        fields.raise_if_any()

        # Zmiana limitu przy wyborze paczki to zmiana planu: nowa wersja (contract, pytanie 3).
        if body.extra_budget_minutes is not None and body.extra_budget_minutes != plan.extra_budget_minutes:
            plan = store.update_plan(
                conn, replace(plan, extra_budget_minutes=body.extra_budget_minutes), plan.version
            )

        world = store.load_world(conn, plan.community_id)
        needs = [store.get_need(conn, need_id) for need_id in need_ids]
        if any(need is None or need.community_id != plan.community_id for need in needs):
            raise validation_error({"need_ids": "Wybierz potrzeby z listy dopasowań tego planu."})
        for need in needs:
            if need.status is NeedStatus.RESERVED or world.active_reservations(need_id=need.id):
                raise ApiError(409, "NEED_RESERVED", NEED_RESERVED_MESSAGE, {"need_id": need.id})
            problems = [
                v
                for v in check_need(plan, need, world, now).violations
                if v.code is not ReasonCode.OVER_BUDGET
            ]
            if problems:
                raise validation_error({"need_ids": f"„{need.title}”: {problems[0].reason}"})

        builder = builder_for(plan, store.load_graph(conn))
        evaluation = evaluate(plan, needs, world, builder)
        option = evaluation.option
        if option is None:
            reason = (
                evaluation.violations[0].reason if evaluation.violations else "Ta paczka nie jest wykonalna."
            )
            raise validation_error({"need_ids": reason})
        other = [v for v in evaluation.violations if v.code is not ReasonCode.OVER_BUDGET]
        if other:
            raise validation_error({"need_ids": other[0].reason})
        if evaluation.violations:
            raise ApiError(
                409,
                "OVER_BUDGET",
                "Ten wybór przekracza Twój limit dodatkowego czasu.",
                {"delta_minutes": option.delta_minutes, "extra_budget_minutes": plan.extra_budget_minutes},
            )

        shares = split_delta(plan, needs, world, option, builder)
        fusion = {
            "id": f"fusion_{secrets.token_hex(4)}",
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
        }
        store.insert_fusion(conn, fusion)
        for need in needs:
            # Nowa propozycja zastępuje wcześniejsze niepotwierdzone dla tej potrzeby w tym planie.
            store.expire_pending_assignments(conn, need_id=need.id, plan_id=plan.id)
            start_at, end_at = need_window(option, need.id)
            store.insert_assignment(
                conn,
                {
                    "id": f"asg_{secrets.token_hex(4)}",
                    "fusion_id": fusion["id"],
                    "plan_id": plan.id,
                    "need_id": need.id,
                    "need_version": need.version,
                    "status": "PARTIALLY_ACCEPTED",  # wybór gospodarza = jego zgoda
                    "host_decision": "ACCEPTED",
                    "requester_decision": "PENDING",
                    "proposed_start_at": clock.to_iso(start_at),
                    "proposed_end_at": clock.to_iso(end_at),
                    "extra_minutes": shares[need.id],
                    "estimated_cost_grosz": need.estimated_cost_grosz,
                    "version": 1,
                },
            )
        store.set_fusion_status(conn, fusion["id"])

    by_id = {need.id: need for need in needs}
    return {
        "fusion": serialize.fusion_json(store.get_fusion(conn, fusion["id"])),
        "assignments": [
            serialize.assignment_json(row, plan, by_id[row["need_id"]], world, now)
            for row in store.list_fusion_assignments(conn, fusion["id"])
        ],
    }
