"""Konta demo i reset seeda (contract: GET /api/demo/users, POST /api/demo/reset).

Przełączanie konta = frontend wysyła inny nagłówek ``X-Demo-User``; tu tylko lista kont.
Reset działa wyłącznie w trybie demo (``STYK_DEMO_MODE=1``), bo kasuje dane.
"""

from fastapi import APIRouter
from pydantic import BaseModel

from app import clock, config, db
from app.api import serialize
from app.api.deps import Conn
from app.api.errors import forbidden
from app.api.validation import Fields
from app.db import seed, store

router = APIRouter(prefix="/demo", tags=["demo"])


class ClockShift(BaseModel):
    delta_minutes: int = 0
    reset: bool = False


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
    clock.reset_demo_offset()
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


@router.post("/showcase")
def demo_showcase(conn: Conn) -> dict:
    """Bogaty seed kampusu: scenariusze A/B + pełne zakładki Fuzje, Powtórka, Radar i Projekty."""
    if not config.DEMO_MODE:
        raise forbidden("Reset danych jest dostępny tylko w trybie demo.")
    clock.reset_demo_offset()
    t = seed.seed_time(clock.now())
    with db.transaction(conn):
        seed.reset_showcase(conn, t)
    return {
        "ok": True,
        "reset_at": serialize.iso(t),
        "seed": "showcase",
        "users": store.count(conn, "users"),
        "needs_open": store.count(conn, "needs", "status = 'OPEN'"),
        "plans_open": store.count(conn, "plans", "status = 'OPEN'"),
        "projects_open": store.count(conn, "projects", "status = 'OPEN'"),
    }


@router.post("/clock")
def demo_clock(body: ClockShift) -> dict:
    """Przesunięcie zegara demo pod pokaz wygaśnięcia TTL na żywo (§9A, T07)."""
    if not config.DEMO_MODE:
        raise forbidden("Zegar demo jest dostępny tylko w trybie demo.")
    fields = Fields()
    fields.between("delta_minutes", body.delta_minutes, -720, 2880, "Przesunięcie od -720 do 2880 minut.")
    fields.raise_if_any()
    if body.reset:
        clock.reset_demo_offset()
    else:
        clock.advance_demo_minutes(body.delta_minutes)
    return {
        "ok": True,
        "now": serialize.iso(clock.now()),
        "offset_minutes": clock.demo_offset_minutes(),
    }
