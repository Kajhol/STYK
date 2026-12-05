"""Wspólne fixtury testów backendu.

Każdy test dostaje własną bazę w katalogu tymczasowym, więc testy nigdy nie dotykają
lokalnej bazy deweloperskiej (backend/styk.db) i mogą działać równolegle.
"""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app import config, db
from app.main import app


@pytest.fixture(autouse=True)
def isolated_database(tmp_path, monkeypatch) -> Iterator[None]:
    monkeypatch.setattr(config, "DATABASE_URL", f"sqlite:///{(tmp_path / 'test.db').as_posix()}")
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
