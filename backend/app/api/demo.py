"""Konta demo i reset seeda (contract: GET /api/demo/users, POST /api/demo/reset).

Przełączanie konta = frontend wysyła inny nagłówek ``X-Demo-User``; tu tylko lista kont.
Reset działa wyłącznie w trybie demo (``STYK_DEMO_MODE=1``), bo kasuje dane.
"""

from fastapi import APIRouter

from app import clock, config, db
from app.api import serialize
from app.api.deps import Conn
from app.api.errors import forbidden
from app.db import seed, store

router = APIRouter(prefix="/demo", tags=["demo"])


@router.get("/users")
def demo_users(conn: Conn) -> dict:
    return {
        "users": [{"id": user.id, "display_name": user.display_name} for user in store.list_users(conn)],
        "fictional": True,
    }


@router.post("/reset")
def demo_reset(conn: Conn) -> dict:
    if not config.DEMO_MODE:
        raise forbidden("Reset danych jest dostępny tylko w trybie demo.")
    t = seed.seed_time(clock.now())
    with db.transaction(conn):
        seed.reset(conn, t)
    return {
        "ok": True,
        "reset_at": serialize.iso(t),
        "seed": "fictional",
        "users": store.count(conn, "users"),
        "needs_open": store.count(conn, "needs", "status = 'OPEN'"),
        "plans_open": store.count(conn, "plans", "status = 'OPEN'"),
    }
