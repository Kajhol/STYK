"""Konta zalogowane przez Microsoft i ich sesje (tabele ``auth_identities``, ``auth_sessions``).

Osobny moduł zamiast ``store.py``, żeby logowanie nie mieszało się z danymi silnika.
Zapisy wywołuj wewnątrz ``with db.transaction(conn):``.
"""

from __future__ import annotations

import hashlib
import secrets
import sqlite3
from datetime import datetime, timedelta

from app import clock
from app.auth.microsoft import Identity
from app.db import store
from app.engine.model import User

SESSION_TTL = timedelta(days=7)


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def upsert_identity(conn: sqlite3.Connection, identity: Identity, community_id: str, now: datetime) -> User:
    """Konto zakładane raz na tożsamość Microsoft; kolejne logowania odświeżają e-mail i afiliację."""
    row = conn.execute(
        "SELECT user_id FROM auth_identities WHERE provider = 'microsoft' AND subject = ?",
        (identity.subject,),
    ).fetchone()
    if row is None:
        user_id = f"u_{secrets.token_hex(6)}"
        # users.verification_status zostaje UNVERIFIED (CHECK w schema.sql zna tylko DEMO/UNVERIFIED);
        # dowodem afiliacji jest wiersz w auth_identities.
        conn.execute(
            "INSERT INTO users (id, display_name, community_id, verification_status)"
            " VALUES (?, ?, ?, 'UNVERIFIED')",
            (user_id, identity.display_name, community_id),
        )
        conn.execute(
            "INSERT INTO auth_identities (provider, subject, user_id, email, affiliation, verified_at)"
            " VALUES ('microsoft', ?, ?, ?, ?, ?)",
            (identity.subject, user_id, identity.email, identity.affiliation, clock.to_iso(now)),
        )
    else:
        user_id = row["user_id"]
        conn.execute(
            "UPDATE auth_identities SET email = ?, affiliation = ?, verified_at = ?"
            " WHERE provider = 'microsoft' AND subject = ?",
            (identity.email, identity.affiliation, clock.to_iso(now), identity.subject),
        )
    user = store.get_user(conn, user_id)
    assert user is not None
    return user


def verification(conn: sqlite3.Connection, user_id: str) -> dict | None:
    row = conn.execute(
        "SELECT provider, email, affiliation, verified_at FROM auth_identities WHERE user_id = ?",
        (user_id,),
    ).fetchone()
    if row is None:
        return None
    return {
        "provider": row["provider"],
        "email": row["email"],
        "affiliation": row["affiliation"],
        "verified_at": row["verified_at"],
    }


def create_session(conn: sqlite3.Connection, user_id: str, now: datetime) -> str:
    """Zwraca token do ciasteczka. W bazie zostaje tylko jego skrót."""
    token = secrets.token_urlsafe(32)
    conn.execute(
        "INSERT INTO auth_sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (_hash(token), user_id, clock.to_iso(now), clock.to_iso(now + SESSION_TTL)),
    )
    return token


def session_user(conn: sqlite3.Connection, token: str, now: datetime) -> User | None:
    row = conn.execute(
        "SELECT user_id, expires_at FROM auth_sessions WHERE token_hash = ?", (_hash(token),)
    ).fetchone()
    if row is None or clock.parse_iso(row["expires_at"]) <= now:
        return None
    return store.get_user(conn, row["user_id"])


def delete_session(conn: sqlite3.Connection, token: str) -> None:
    conn.execute("DELETE FROM auth_sessions WHERE token_hash = ?", (_hash(token),))
