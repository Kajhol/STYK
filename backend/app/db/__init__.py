"""Dostęp do bazy SQLite (moduł standardowy ``sqlite3``, bez ORM).

- ``connect()`` otwiera połączenie z włączonymi kluczami obcymi i wierszami jak słowniki.
- ``init_db()`` wykonuje ``schema.sql`` (idempotentnie: używaj ``CREATE TABLE IF NOT EXISTS``).
- Transakcje przy akceptacji/rezerwacji: ``with transaction(conn): ...`` (BEGIN IMMEDIATE),
  żeby ta sama potrzeba nie dostała dwóch potwierdzonych przypisań (FUSION_Concept §6, T09).

Tabele dodaje task 2.1. Silnik (app/engine) NIE importuje tego modułu.
"""

import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from app import config

SCHEMA_PATH = Path(__file__).with_name("schema.sql")


def database_path(url: str | None = None) -> Path:
    """Zamienia ``sqlite:///./styk.db`` na ścieżkę. Ścieżki względne liczone od katalogu backend/."""
    url = url or config.DATABASE_URL
    prefix = "sqlite:///"
    if not url.startswith(prefix):
        raise ValueError(f"Obsługiwany jest tylko SQLite (sqlite:///...), dostałem: {url!r}")
    path = Path(url[len(prefix) :])
    return path if path.is_absolute() else (config.BACKEND_DIR / path).resolve()


def connect(path: Path | str | None = None) -> sqlite3.Connection:
    target = str(path) if path is not None else str(database_path())
    conn = sqlite3.connect(target, isolation_level=None, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 5000")
    return conn


def init_db(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))


@contextmanager
def transaction(conn: sqlite3.Connection) -> Iterator[sqlite3.Connection]:
    """Transakcja z blokadą zapisu od początku (BEGIN IMMEDIATE). Rollback przy wyjątku."""
    conn.execute("BEGIN IMMEDIATE")
    try:
        yield conn
    except BaseException:
        conn.execute("ROLLBACK")
        raise
    conn.execute("COMMIT")
