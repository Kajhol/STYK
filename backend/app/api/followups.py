"""Kolejna fuzja i Role Switch (contract: /api/follow-ups..., FUSION_Concept §5, T12).

Zasady:
- zgodę na kolejny kontakt daje każda strona prywatnie i tylko po ``COMPLETED`` (obu potwierdzeniach);
- API nigdy nie zwraca zgody drugiej osoby: ``consents`` to tylko zgody aktora, a ``GET /follow-ups``
  przy zgodzie jednej strony wygląda dokładnie tak samo jak przy braku zgód i braku dopasowania;
- sugestię liczy silnik (``app.engine.role_switch``) na aktualnych planach i potrzebach, z tymi samymi
  ograniczeniami co Fusion Engine; brak okazji = brak sugestii;
- zgoda to okazja do kontaktu, nie obowiązek: bez długu, rankingów i wymiany jeden za jeden.
"""

from __future__ import annotations

import sqlite3

from fastapi import APIRouter
from pydantic import BaseModel

from app import clock, db
from app.api import serialize
from app.api.deps import Actor, Conn
from app.api.errors import ApiError, forbidden, not_found
from app.db import store
from app.engine.model import PlanStatus, User
from app.engine.role_switch import follow_ups

router = APIRouter(tags=["follow-ups"])

CONSENT_NOTE = (
    "Odpowiedź pokazuje WYŁĄCZNIE zgodę zalogowanej osoby; zgoda drugiej strony nigdy nie jest zwracana."
)
NOT_COMPLETED_MESSAGE = (
    "Zgodę na kolejny kontakt można dać dopiero po potwierdzeniu wykonania przez obie strony."
)


class FollowUpChoice(BaseModel):
    opt_in: bool


def _parties(conn: sqlite3.Connection, row: sqlite3.Row) -> tuple[str, str]:
    plan, need = store.get_plan(conn, row["plan_id"]), store.get_need(conn, row["need_id"])
    return plan.host_id, need.requester_id


def _other(conn: sqlite3.Connection, row: sqlite3.Row, actor: User) -> str:
    host_id, requester_id = _parties(conn, row)
    if actor.id not in (host_id, requester_id):
        raise forbidden("Ta fuzja Cię nie dotyczy.")
    return requester_id if actor.id == host_id else host_id


def _consent_json(row: sqlite3.Row, world) -> dict:
    return {
        "completed_assignment_id": row["completed_assignment_id"],
        "other_user": serialize.person(row["other_user_id"], world),
        "opt_in": bool(row["opt_in"]),
        "updated_at": serialize.iso(clock.parse_iso(row["updated_at"])),
    }


@router.post("/assignments/{assignment_id}/follow-up")
def set_follow_up(assignment_id: str, body: FollowUpChoice, actor: Actor, conn: Conn) -> dict:
    with db.transaction(conn):
        row = store.get_assignment(conn, assignment_id)
        if row is None:
            raise not_found("Nie ma takiej propozycji.")
        other = _other(conn, row, actor)
        if row["status"] != "COMPLETED":
            raise ApiError(409, "NOT_COMPLETED", NOT_COMPLETED_MESSAGE)
        store.set_follow_up_consent(
            conn,
            user_id=actor.id,
            other_user_id=other,
            assignment_id=assignment_id,
            opt_in=body.opt_in,
            at=clock.to_iso(clock.now()),
        )
    world = store.load_world(conn, actor.community_id)
    mine = next(
        c
        for c in store.list_follow_up_consents(conn, actor.id)
        if c["completed_assignment_id"] == assignment_id
    )
    return {"consent": _consent_json(mine, world), "note": CONSENT_NOTE}


@router.get("/follow-ups/consents")
def list_consents(actor: Actor, conn: Conn) -> dict:
    world = store.load_world(conn, actor.community_id)
    return {"consents": [_consent_json(row, world) for row in store.list_follow_up_consents(conn, actor.id)]}


@router.get("/follow-ups")
def list_follow_ups(actor: Actor, conn: Conn) -> dict:
    """Sugestie tylko przy obustronnej zgodzie i realnym dopasowaniu; inaczej pusta lista (T12)."""
    now = clock.now()
    world = store.load_world(conn, actor.community_id)
    graph = store.load_graph(conn)
    plans = store.list_plans(conn, actor.community_id, (PlanStatus.OPEN,))
    needs = store.list_needs(conn, actor.community_id)  # tylko OPEN

    # Jedna sugestia na parę osób: z ostatniej zakończonej fuzji, w której obie strony dały zgodę.
    latest: dict[str, sqlite3.Row] = {}
    for row in store.list_assignments_for_user(conn, actor.id):
        if row["status"] != "COMPLETED":
            continue
        host_id, requester_id = _parties(conn, row)
        other = requester_id if actor.id == host_id else host_id
        if store.has_opted_in(conn, actor.id, row["id"]) and store.has_opted_in(conn, other, row["id"]):
            latest[other] = row

    suggestions = []
    for other, row in sorted(latest.items()):
        host_id, requester_id = _parties(conn, row)
        found = follow_ups(host_id, requester_id, plans, needs, world, now, graph)
        if not found:
            continue
        best = found[0]
        host_name = serialize.person(best.plan.host_id, world)["display_name"]
        requester_name = serialize.person(best.need.requester_id, world)["display_name"]
        lead = (
            f"Teraz {host_name} jest gospodarzem, a {requester_name} zgłasza potrzebę."
            if best.roles_swapped
            else f"{host_name} znów ma plan, w którym zmieści się potrzeba: {requester_name}."
        )
        suggestions.append(
            {
                "from_assignment_id": row["id"],
                "other_user": serialize.person(other, world),
                "roles_swapped": best.roles_swapped,
                "plan": serialize.plan_json(best.plan, world, now),
                "need": serialize.need_json(best.need, world, now),
                "option": serialize.option_json(best.option, {best.need.id: best.need}, world, now),
                "explanation": f"{lead} To okazja do kontaktu, nie obowiązek.",
            }
        )
    return {"suggestions": suggestions}
