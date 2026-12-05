import os

import pytest

from app import clock, config, db


def test_clock_uses_demo_override_and_returns_utc(monkeypatch):
    monkeypatch.setattr(config, "NOW_OVERRIDE", "2026-12-06T09:00:00+01:00")
    now = clock.now()
    assert clock.to_iso(now) == "2026-12-06T08:00:00+00:00"
    assert clock.to_local(now).hour == 9  # Europe/Warsaw w grudniu = UTC+1


def test_clock_rejects_naive_datetime():
    with pytest.raises(ValueError):
        clock.parse_iso("2026-12-06T09:00:00")


def test_dotenv_loader_does_not_override_existing_env(tmp_path, monkeypatch):
    env_file = tmp_path / ".env"
    env_file.write_text("# komentarz\nSTYK_TEST_A=z_pliku\nSTYK_TEST_B='cudzyslow'\n\n", encoding="utf-8")
    monkeypatch.setenv("STYK_TEST_A", "z_systemu")
    monkeypatch.delenv("STYK_TEST_B", raising=False)
    config.load_dotenv(env_file)
    assert os.environ["STYK_TEST_A"] == "z_systemu"
    assert os.environ["STYK_TEST_B"] == "cudzyslow"
    monkeypatch.delenv("STYK_TEST_B")


def test_relative_database_path_is_inside_backend(monkeypatch):
    monkeypatch.setattr(config, "DATABASE_URL", "sqlite:///./styk.db")
    assert db.database_path() == (config.BACKEND_DIR / "styk.db").resolve()


def test_init_db_is_idempotent_and_enforces_foreign_keys(conn):
    db.init_db(conn)  # drugi raz nie może się wywrócić
    assert conn.execute("PRAGMA foreign_keys").fetchone()[0] == 1


def test_transaction_rolls_back_on_error(conn):
    with pytest.raises(RuntimeError):
        with db.transaction(conn):
            conn.execute("INSERT INTO app_meta (key, value) VALUES ('k', 'v')")
            raise RuntimeError("przerwij")
    assert conn.execute("SELECT COUNT(*) FROM app_meta").fetchone()[0] == 0
