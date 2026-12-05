"""Ekran Start: aktywne rzeczy aktora jednym zapytaniem (contract: ``GET /api/me/home``).

Tylko odczyt, bez silnika i bez LLM. Statusy liczone tak samo jak w pozostałych odpowiedziach
(``serialize``), więc po TTL propozycja nie wisi już jako „do decyzji”, a przeterminowana
potrzeba nie udaje aktywnej.
"""

from __future__ import annotations

from fastapi import APIRouter

from app import clock
from app.api import serialize
from app.api.deps import Actor, Conn
from app.db import store
from app.engine.model import NeedStatus

router = APIRouter(prefix="/me", tags=["me"])

ACTIVE_NEED_STATUSES = (NeedStatus.OPEN, NeedStatus.RESERVED)


@router.get("/home")
def home(actor: Actor, conn: Conn) -> dict:
    now = clock.now()
    world = store.load_world(conn, actor.community_id)
    plans = [plan for plan in store.list_plans(conn, actor.community_id) if plan.host_id == actor.id]
    needs = [
        need
        for need in store.list_needs(conn, actor.community_id, ACTIVE_NEED_STATUSES)
        if need.requester_id == actor.id and serialize.need_status(need, now) != NeedStatus.EXPIRED.value
    ]
    to_decide = []
    for row in store.list_assignments_for_user(conn, actor.id):
        plan, need = store.get_plan(conn, row["plan_id"]), store.get_need(conn, row["need_id"])
        field = "host_decision" if actor.id == plan.host_id else "requester_decision"
        if serialize.assignment_status(row, plan, now) in serialize.PENDING and row[field] == "PENDING":
            to_decide.append(serialize.assignment_json(row, plan, need, world, now))
    return {
        "plans": [serialize.plan_json(plan, world, now) for plan in plans],
        "needs": [serialize.need_json(need, world, now) for need in needs],
        "assignments_to_decide": to_decide,
    }
