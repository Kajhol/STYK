"""Zależności endpointów: połączenie z bazą na żądanie i aktor z nagłówka ``X-Demo-User``.

Aktor zawsze z nagłówka, nigdy z body (contract/api.md „Konto demo”). W produkcji zastąpi go sesja.
"""

from __future__ import annotations

import sqlite3
from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Header

from app import db
from app.api.errors import ApiError
from app.db import store
from app.engine.model import User


def get_conn() -> Iterator[sqlite3.Connection]:
    conn = db.connect()
    try:
        yield conn
    finally:
        conn.close()


Conn = Annotated[sqlite3.Connection, Depends(get_conn)]


def current_user(conn: Conn, x_demo_user: Annotated[str | None, Header()] = None) -> User:
    user = store.get_user(conn, x_demo_user) if x_demo_user else None
    if user is None or not user.active:
        raise ApiError(401, "UNAUTHENTICATED", "Wybierz konto demo.")
    return user


Actor = Annotated[User, Depends(current_user)]
