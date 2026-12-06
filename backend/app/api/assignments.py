"""Przypisania: odczyt, akceptacja, odmowa, anulowanie i wykonanie (contract: /api/assignments..., §7).

Zasady:
- każda decyzja w ``db.transaction`` (BEGIN IMMEDIATE), czas tylko z ``clock.now()``;
- aktor musi być stroną (gospodarz planu albo autor potrzeby), wersja musi się zgadzać (T10);
- powtórzona ta sama decyzja niczego nie dubluje, zwraca aktualny stan (idempotencja, T08);
- po TTL nie ma nowych zgód, wcześniejsze CONFIRMED zostają (T07);
- dopiero obie zgody + ponowna walidacja silnika = atomowa rezerwacja potrzeby, czasu
  i budżetu (T09; jedną aktywną rezerwację na potrzebę pilnuje też unikalny indeks w bazie);
- plan albo potrzeba zmienione po propozycji = propozycja wygasa, potrzebna nowa zgoda (T10);
- wykonanie potwierdza każda strona osobno; ``COMPLETED`` dopiero po obu potwierdzeniach (T11).
"""

from __future__ import annotations

import secrets
import sqlite3

from fastapi import APIRouter
from pydantic import BaseModel

from app import clock, db
from app.api import serialize
from app.api.deps import Actor, Conn
from app.api.errors import ApiError, forbidden, not_found, version_conflict
from app.api.fusions import NEED_RESERVED_MESSAGE, PLAN_EXPIRED_MESSAGE
from app.db import store
from app.engine.cluster import builder_for, join_option
from app.engine.constraints import ReasonCode
from app.engine.fusion import need_window, revalidate
from app.engine.model import Need, NeedStatus, Plan, PlanStatus, User

router = APIRouter(prefix="/assignments", tags=["assignments"])

PENDING = serialize.PENDING
STALE_MESSAGE = "Ta propozycja jest już nieaktualna."
NOT_CONFIRMED_MESSAGE = "Wykonanie można potwierdzić tylko w potwierdzonej fuzji."


class Decision(BaseModel):
    version: int


def _load(conn: sqlite3.Connection, assignment_id: str, actor: User) -> tuple[sqlite3.Row, Plan, Need]:
    row = store.get_assignment(conn, assignment_id)
    if row is None:
        raise not_found("Nie ma takiej propozycji.")
    plan, need = store.get_plan(conn, row["plan_id"]), store.get_need(conn, row["need_id"])
    if actor.id not in (plan.host_id, need.requester_id):
        raise forbidden("Ta fuzja Cię nie dotyczy.")
    return row, plan, need


def _response(conn: sqlite3.Connection, assignment_id: str) -> dict:
    row = store.get_assignment(conn, assignment_id)
    plan, need = store.get_plan(conn, row["plan_id"]), store.get_need(conn, row["need_id"])
    world = store.load_world(conn, plan.community_id)
    body = {"assignment": serialize.assignment_json(row, plan, need, world, clock.now())}
    reservation = store.get_reservation_for_assignment(conn, assignment_id)
    if reservation is not None and reservation["status"] == "ACTIVE":
        body["reservation"] = serialize.reservation_json(reservation)
    return body


def _stale(row: sqlite3.Row) -> ApiError:
    return ApiError(409, "VERSION_CONFLICT", STALE_MESSAGE, {"current_version": row["version"]})


def _decision_field(actor: User, plan: Plan) -> str:
    return "host_decision" if actor.id == plan.host_id else "requester_decision"


def _rejection(code: ReasonCode, reason: str, version: int) -> ApiError:
    if code is ReasonCode.NEED_RESERVED:
        return ApiError(409, "NEED_RESERVED", NEED_RESERVED_MESSAGE)
    if code is ReasonCode.PLAN_EXPIRED:
        return ApiError(409, "PLAN_EXPIRED", PLAN_EXPIRED_MESSAGE)
    if code is ReasonCode.OVER_BUDGET:
        return ApiError(409, "OVER_BUDGET", f"Plan nie ma już tyle wolnego czasu. {reason}")
    return ApiError(409, "VERSION_CONFLICT", reason, {"current_version": version})


@router.get("")
def list_assignments(actor: Actor, conn: Conn) -> dict:
    now = clock.now()
    world = store.load_world(conn, actor.community_id)
    return {
        "assignments": [
            serialize.assignment_json(
                row, store.get_plan(conn, row["plan_id"]), store.get_need(conn, row["need_id"]), world, now
            )
            for row in store.list_assignments_for_user(conn, actor.id)
        ]
    }


@router.get("/{assignment_id}")
def get_assignment(assignment_id: str, actor: Actor, conn: Conn) -> dict:
    _load(conn, assignment_id, actor)
    return _response(conn, assignment_id)


@router.post("/{assignment_id}/accept")
def accept(assignment_id: str, body: Decision, actor: Actor, conn: Conn) -> dict:
    now = clock.now()
    error: ApiError | None = None  # błąd zgłaszany po zapisie (np. propozycja wygasła)
    with db.transaction(conn):
        row, plan, need = _load(conn, assignment_id, actor)
        field = _decision_field(actor, plan)
        if row[field] == "ACCEPTED" and row["status"] in (*PENDING, "CONFIRMED"):
            return _response(conn, assignment_id)  # ta sama zgoda drugi raz: bez zmian (T08)
        if need.status is NeedStatus.RESERVED and row["status"] == "EXPIRED":
            # Przegrany wyścig: inna propozycja tej potrzeby została właśnie potwierdzona (T09).
            raise ApiError(409, "NEED_RESERVED", NEED_RESERVED_MESSAGE)
        if row["status"] not in PENDING:
            raise _stale(row)
        if body.version != row["version"]:
            raise version_conflict(row["version"])
        if plan.status is not PlanStatus.OPEN or now >= plan.accept_until:
            raise ApiError(409, "PLAN_EXPIRED", PLAN_EXPIRED_MESSAGE)  # T07: decyduje zegar serwera

        fusion = store.get_fusion(conn, row["fusion_id"])
        if need.status is NeedStatus.RESERVED:
            store.update_assignment(conn, assignment_id, row["version"], status="EXPIRED")
            error = ApiError(409, "NEED_RESERVED", NEED_RESERVED_MESSAGE)
        elif plan.version != fusion["plan_version"] or need.version != row["need_version"]:
            store.update_assignment(conn, assignment_id, row["version"], status="EXPIRED")
            error = version_conflict(row["version"] + 1)
        else:
            decisions = {
                "host_decision": row["host_decision"],
                "requester_decision": row["requester_decision"],
            }
            decisions[field] = "ACCEPTED"
            if set(decisions.values()) != {"ACCEPTED"}:
                store.update_assignment(
                    conn, assignment_id, row["version"], status="PARTIALLY_ACCEPTED", **{field: "ACCEPTED"}
                )
            elif field == "host_decision":
                # Prośba o dołączenie (potrzebujący zgodził się pierwszy): gospodarz przyjmuje ją teraz.
                error = _confirm_join(conn, row, plan, need, now)
            else:
                error = _confirm(conn, row, plan, need, field, now)
        store.set_fusion_status(conn, row["fusion_id"])
    if error is not None:
        raise error
    return _response(conn, assignment_id)


def _confirm_join(conn: sqlite3.Connection, row, plan: Plan, need: Need, now) -> ApiError | None:
    """Gospodarz przyjmuje prośbę o dołączenie: silnik przelicza okno na aktualnych rezerwacjach.

    Prośba była policzona, zanim gospodarz przyjął inne osoby, więc jej okno i koszt mogły się zmienić.
    - nie mieści się już (budżet, miejsca, termin): błąd, prośba zostaje bez zmian do decyzji;
    - to samo okno: koszt krańcowy z silnika (np. Adam po Julii +5, nie +15) i atomowa rezerwacja;
    - inne okno: nowy termin jako propozycja gospodarza; potrzebujący musi zgodzić się ponownie,
      bo nie przesuwamy uzgodnionych terminów bez zgody (§7).
    """
    world = store.load_world(conn, plan.community_id)
    option, violation = join_option(plan, need, world, now, builder_for(plan, store.load_graph(conn)))
    if violation is not None or option is None:
        if violation is None:
            return ApiError(409, "NOT_FEASIBLE", "Nie da się ułożyć terminu.", {"code": "TIME_WINDOW"})
        if violation.code is ReasonCode.OVER_BUDGET:
            return ApiError(
                409, "OVER_BUDGET", f"Ta prośba nie mieści się w Twoim limicie. {violation.reason}"
            )
        return _rejection(violation.code, violation.reason, row["version"])
    start_at, end_at = need_window(option, need.id)
    stored = (clock.parse_iso(row["proposed_start_at"]), clock.parse_iso(row["proposed_end_at"]))
    if (start_at, end_at) != stored:
        store.update_assignment(
            conn,
            row["id"],
            row["version"],
            status="PARTIALLY_ACCEPTED",
            host_decision="ACCEPTED",
            requester_decision="PENDING",
            proposed_start_at=clock.to_iso(start_at),
            proposed_end_at=clock.to_iso(end_at),
            extra_minutes=option.delta_minutes,
        )
        return None
    if option.delta_minutes != row["extra_minutes"]:
        store.update_assignment(conn, row["id"], row["version"], extra_minutes=option.delta_minutes)
        row = store.get_assignment(conn, row["id"])
    return _confirm(conn, row, plan, need, "host_decision", now)


def _confirm(conn: sqlite3.Connection, row, plan: Plan, need: Need, field: str, now) -> ApiError | None:
    """Obie zgody: ponowna walidacja całego planu na aktualnych rezerwacjach i atomowa rezerwacja."""
    start_at, end_at = clock.parse_iso(row["proposed_start_at"]), clock.parse_iso(row["proposed_end_at"])
    world = store.load_world(conn, plan.community_id)
    violation = revalidate(
        plan, need, world, now, start_at=start_at, end_at=end_at, extra_minutes=row["extra_minutes"]
    )
    if violation is not None:
        store.update_assignment(conn, row["id"], row["version"], status="EXPIRED", **{field: "ACCEPTED"})
        return _rejection(violation.code, violation.reason, row["version"] + 1)
    try:
        store.insert_reservation(
            conn,
            {
                "id": f"res_{secrets.token_hex(4)}",
                "plan_id": plan.id,
                "need_id": need.id,
                "assignment_id": row["id"],
                "start_at": row["proposed_start_at"],
                "end_at": row["proposed_end_at"],
                "extra_minutes": row["extra_minutes"],
                "cost_grosz": row["estimated_cost_grosz"],
            },
        )
    except sqlite3.IntegrityError:  # druga aktywna rezerwacja tej potrzeby: baza nie pozwala (T09)
        store.update_assignment(conn, row["id"], row["version"], status="EXPIRED", **{field: "ACCEPTED"})
        return ApiError(409, "NEED_RESERVED", NEED_RESERVED_MESSAGE)
    store.update_assignment(conn, row["id"], row["version"], status="CONFIRMED", **{field: "ACCEPTED"})
    store.set_need_status(conn, need.id, NeedStatus.RESERVED.value)
    store.expire_pending_assignments(conn, need_id=need.id, except_id=row["id"])
    return None


@router.post("/{assignment_id}/decline")
def decline(assignment_id: str, body: Decision, actor: Actor, conn: Conn) -> dict:
    with db.transaction(conn):
        row, plan, _ = _load(conn, assignment_id, actor)
        field = _decision_field(actor, plan)
        if row[field] == "DECLINED":
            return _response(conn, assignment_id)
        if row["status"] not in PENDING:
            raise _stale(row)
        if body.version != row["version"]:
            raise version_conflict(row["version"])
        store.update_assignment(conn, assignment_id, row["version"], status="DECLINED", **{field: "DECLINED"})
        store.set_fusion_status(conn, row["fusion_id"])
    return _response(conn, assignment_id)


@router.post("/{assignment_id}/cancel")
def cancel(assignment_id: str, body: Decision, actor: Actor, conn: Conn) -> dict:
    now = clock.now()
    with db.transaction(conn):
        row, _, need = _load(conn, assignment_id, actor)
        if row["status"] == "CANCELLED":
            return _response(conn, assignment_id)
        if row["status"] not in (*PENDING, "CONFIRMED"):
            raise _stale(row)
        if body.version != row["version"]:
            raise version_conflict(row["version"])
        store.update_assignment(conn, assignment_id, row["version"], status="CANCELLED")
        if row["status"] == "CONFIRMED":
            # Zwolnienie: czas i budżet wracają do planu, potrzeba do puli, jeśli termin nie minął.
            store.release_reservation(conn, assignment_id)
            back = NeedStatus.OPEN if now < need.deadline_at else NeedStatus.EXPIRED
            store.set_need_status(conn, need.id, back.value)
        store.set_fusion_status(conn, row["fusion_id"])
    return _response(conn, assignment_id)


@router.post("/{assignment_id}/complete")
def complete(assignment_id: str, actor: Actor, conn: Conn) -> dict:
    """Potwierdzenie wykonania przez jedną stronę; dopiero obie strony = ``COMPLETED`` (T11)."""
    now = clock.now()
    with db.transaction(conn):
        row, plan, need = _load(conn, assignment_id, actor)
        field = "host_confirmed_at" if actor.id == plan.host_id else "requester_confirmed_at"
        if row["status"] == "COMPLETED" or (row["status"] == "CONFIRMED" and row[field] is not None):
            return _response(conn, assignment_id)  # drugie potwierdzenie tej samej osoby: bez zmian
        if row["status"] != "CONFIRMED":
            raise ApiError(409, "NOT_CONFIRMED", NOT_CONFIRMED_MESSAGE)
        other = "requester_confirmed_at" if field == "host_confirmed_at" else "host_confirmed_at"
        if row[other] is None:
            store.update_assignment(conn, assignment_id, row["version"], **{field: clock.to_iso(now)})
        else:
            store.update_assignment(
                conn, assignment_id, row["version"], status="COMPLETED", **{field: clock.to_iso(now)}
            )
            store.set_need_status(conn, need.id, NeedStatus.COMPLETED.value)
        store.set_fusion_status(conn, row["fusion_id"])
    return _response(conn, assignment_id)
