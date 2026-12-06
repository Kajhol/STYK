"""Wspólne fixtury testów backendu.

Każdy test dostaje własną bazę w katalogu tymczasowym, więc testy nigdy nie dotykają
lokalnej bazy deweloperskiej (backend/styk.db) i mogą działać równolegle.
"""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app import clock, config, db
from app.main import app


@pytest.fixture(autouse=True)
def isolated_database(tmp_path, monkeypatch) -> Iterator[None]:
    monkeypatch.setattr(config, "DATABASE_URL", f"sqlite:///{(tmp_path / 'test.db').as_posix()}")
    monkeypatch.setattr(clock, "_demo_offset_minutes", 0)
    yield


@pytest.fixture
def conn():
    connection = db.connect()
    db.init_db(connection)
    yield connection
    connection.close()


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(app) as test_client:  # uruchamia lifespan (init_db) na bazie testowej
        yield test_client


DEMO_T = "2026-12-06T10:00:00+01:00"  # T scenariusza A z contract/fixtures


@pytest.fixture
def demo(client, monkeypatch) -> TestClient:
    """Klient na świeżym seedzie z zegarem demo ustawionym na T (jak w kontrakcie)."""
    monkeypatch.setattr(config, "NOW_OVERRIDE", DEMO_T)
    assert client.post("/api/demo/reset").status_code == 200
    return client


def as_user(user_id: str) -> dict[str, str]:
    return {"X-Demo-User": user_id}
