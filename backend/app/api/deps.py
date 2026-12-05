"""Zależności endpointów: połączenie z bazą na żądanie i aktor z sesji albo nagłówka ``X-Demo-User``.

Aktor nigdy z body (contract/api.md „Konto demo”). Najpierw sesja po logowaniu kontem Polsl
(ciasteczko HttpOnly ``styk_session``, app/api/auth.py), potem konto demo z nagłówka.
"""

from __future__ import annotations

import sqlite3
from collections.abc import Iterator
from typing import Annotated

from fastapi import Cookie, Depends, Header

from app import clock, db
from app.api.errors import ApiError
from app.db import accounts, store
from app.engine.model import User


def get_conn() -> Iterator[sqlite3.Connection]:
    conn = db.connect()
    try:
        yield conn
    finally:
        conn.close()


Conn = Annotated[sqlite3.Connection, Depends(get_conn)]


SESSION_COOKIE = "styk_session"


def current_user(
    conn: Conn,
    x_demo_user: Annotated[str | None, Header()] = None,
    styk_session: Annotated[str | None, Cookie()] = None,
) -> User:
    user = accounts.session_user(conn, styk_session, clock.now()) if styk_session else None
    if user is None and x_demo_user:
        user = store.get_user(conn, x_demo_user)
    if user is None or not user.active:
        raise ApiError(401, "UNAUTHENTICATED", "Wybierz konto demo.")
    return user


Actor = Annotated[User, Depends(current_user)]
