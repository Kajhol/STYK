"""Logowanie kontem Polsl przez Microsoft: claimy, konto zakładane raz, sesja, tryb demo bez klucza.

Testy działają bez sieci: wymiana kodu na token jest podmieniona (``microsoft.exchange_code``).
"""

import base64
import json
import urllib.parse
from datetime import UTC, datetime

import pytest

from app import config
from app.auth import microsoft
from tests.conftest import as_user

TENANT = "ab840be7-206b-432c-bd22-4c20fdc1b261"
CLIENT_ID = "test-client-id"
NOW = datetime(2026, 12, 6, 9, 0, tzinfo=UTC)


def claims(**overrides) -> dict:
    base = {
        "iss": f"https://login.microsoftonline.com/{TENANT}/v2.0",
        "aud": CLIENT_ID,
        "tid": TENANT,
        "oid": "oid-123",
        "sub": "sub-123",
        "nonce": "n0nce",
        "exp": int(NOW.timestamp()) + 3600,
        "name": "Igor Testowy",
        "preferred_username": "xy123456@student.polsl.pl",
    }
    base.update(overrides)
    return {k: v for k, v in base.items() if v is not None}


def jwt(payload: dict) -> str:
    def part(data: dict) -> str:
        return base64.urlsafe_b64encode(json.dumps(data).encode()).rstrip(b"=").decode()

    return f"{part({'alg': 'RS256'})}.{part(payload)}.podpis"


@pytest.fixture
def ms(monkeypatch):
    """Włączone logowanie Microsoft z podmienioną wymianą kodu. Zwraca słownik na claimy tokenu."""
    monkeypatch.setattr(config, "MS_CLIENT_ID", CLIENT_ID)
    monkeypatch.setattr(config, "MS_CLIENT_SECRET", "sekret")
    monkeypatch.setattr(config, "MS_TENANT_ID", TENANT)
    monkeypatch.setattr(config, "APP_URL", "http://localhost:5173/")
    monkeypatch.setattr(config, "NOW_OVERRIDE", NOW.isoformat())
    token_claims: dict = {}
    monkeypatch.setattr(microsoft, "exchange_code", lambda code, flow: jwt(token_claims))
    return token_claims


def login(client, token_claims: dict, **overrides):
    """Pełny przebieg: /login (ciasteczko z state i nonce) → /callback z poprawnym state."""
    start = client.get("/api/auth/microsoft/login", follow_redirects=False)
    assert start.status_code == 302
    query = urllib.parse.parse_qs(urllib.parse.urlparse(start.headers["location"]).query)
    token_claims.clear()
    token_claims.update(claims(nonce=query["nonce"][0], **overrides))
    return client.get(
        "/api/auth/microsoft/callback",
        params={"code": "kod", "state": query["state"][0]},
        follow_redirects=False,
    )


# --- verify_claims (czysta funkcja) ---------------------------------------------------------


@pytest.fixture
def configured(monkeypatch):
    monkeypatch.setattr(config, "MS_CLIENT_ID", CLIENT_ID)
    monkeypatch.setattr(config, "MS_TENANT_ID", TENANT)


def test_student_account_is_accepted(configured):
    identity = microsoft.verify_claims(claims(), nonce="n0nce", now=NOW)
    assert identity.affiliation == "student"
    assert identity.email == "xy123456@student.polsl.pl"
    assert identity.subject == f"{TENANT}:oid-123"
    assert identity.display_name == "Igor Testowy"


def test_staff_account_is_accepted_as_staff(configured):
    identity = microsoft.verify_claims(
        claims(preferred_username="Jan.Kowalski@POLSL.PL"), nonce="n0nce", now=NOW
    )
    assert identity.affiliation == "staff"
    assert identity.email == "jan.kowalski@polsl.pl"


@pytest.mark.parametrize(
    ("overrides", "code"),
    [
        ({"tid": "inny-tenant", "iss": "https://login.microsoftonline.com/inny-tenant/v2.0"}, "WRONG_TENANT"),
        ({"iss": "https://evil.example/v2.0"}, "TOKEN_INVALID"),
        ({"aud": "cudza-aplikacja"}, "TOKEN_INVALID"),
        ({"nonce": "podmieniony"}, "TOKEN_INVALID"),
        ({"exp": int(NOW.timestamp()) - 3600}, "TOKEN_INVALID"),
        ({"preferred_username": "ktos@gmail.com"}, "DOMAIN_NOT_ALLOWED"),
        ({"preferred_username": "ktos@fake-student.polsl.pl.evil.com"}, "DOMAIN_NOT_ALLOWED"),
        ({"preferred_username": None}, "DOMAIN_NOT_ALLOWED"),
    ],
)
def test_invalid_claims_are_rejected(configured, overrides, code):
    with pytest.raises(microsoft.AuthError) as exc:
        microsoft.verify_claims(claims(**overrides), nonce="n0nce", now=NOW)
    assert exc.value.code == code


def test_garbage_token_is_rejected():
    with pytest.raises(microsoft.AuthError) as exc:
        microsoft.decode_claims("to-nie-jest-jwt")
    assert exc.value.code == "TOKEN_INVALID"


def test_authorize_url_uses_polsl_tenant_and_pkce(configured):
    flow = microsoft.LoginFlow.new()
    url = urllib.parse.urlparse(microsoft.authorize_url(flow))
    query = urllib.parse.parse_qs(url.query)
    assert url.path == f"/{TENANT}/oauth2/v2.0/authorize"
    assert query["code_challenge_method"] == ["S256"]
    assert query["state"] == [flow.state] and query["nonce"] == [flow.nonce]
    assert flow.verifier not in url.query  # weryfikator PKCE nie wychodzi do przeglądarki


# --- API ------------------------------------------------------------------------------------


def test_without_client_id_only_demo_works(client):
    assert client.get("/api/auth/providers").json() == {"microsoft": False, "demo": True}
    response = client.get("/api/auth/microsoft/login", follow_redirects=False)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "AUTH_DISABLED"
    me = client.get("/api/me", headers=as_user("u_julia")).json()
    assert me["id"] == "u_julia" and me["verification"] is None


def test_me_requires_session_or_demo_user(client):
    response = client.get("/api/me")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHENTICATED"


def test_login_creates_account_once_and_sets_session(client, ms, conn):
    first = login(client, ms)
    assert first.status_code == 302
    assert first.headers["location"] == "http://localhost:5173/?login=ok"
    assert "httponly" in first.headers["set-cookie"].lower()

    me = client.get("/api/me").json()
    assert me["display_name"] == "Igor Testowy"
    assert me["verification"] == {
        "provider": "microsoft",
        "email": "xy123456@student.polsl.pl",
        "affiliation": "student",
        "verified_at": "2026-12-06T09:00:00+00:00",
    }

    client.post("/api/auth/logout")
    assert login(client, ms).headers["location"].endswith("?login=ok")
    assert client.get("/api/me").json()["id"] == me["id"]  # to samo konto, nie drugie
    assert conn.execute("SELECT COUNT(*) FROM auth_identities").fetchone()[0] == 1


def test_session_token_is_stored_only_as_hash(client, ms, conn):
    login(client, ms)
    token = client.cookies.get("styk_session")
    stored = conn.execute("SELECT token_hash FROM auth_sessions").fetchone()[0]
    assert token and stored != token and len(stored) == 64


def test_session_wins_over_demo_header(client, ms):
    login(client, ms)
    me = client.get("/api/me", headers=as_user("u_julia")).json()
    assert me["id"] != "u_julia" and me["verification"]["affiliation"] == "student"


def test_logout_ends_session(client, ms):
    login(client, ms)
    assert client.post("/api/auth/logout").json() == {"ok": True}
    client.cookies.clear()  # przeglądarka usuwa ciasteczko po Set-Cookie z max-age=0
    assert client.get("/api/me").status_code == 401


def test_old_session_cookie_is_rejected_after_logout(client, ms):
    login(client, ms)
    token = client.cookies.get("styk_session")
    client.post("/api/auth/logout")
    client.cookies.clear()
    client.cookies.set("styk_session", token)
    assert client.get("/api/me").status_code == 401


def test_wrong_domain_redirects_back_with_error_and_no_account(client, ms, conn):
    response = login(client, ms, preferred_username="ktos@gmail.com")
    assert response.headers["location"] == "http://localhost:5173/?login_error=DOMAIN_NOT_ALLOWED"
    assert "styk_session" not in client.cookies
    assert conn.execute("SELECT COUNT(*) FROM auth_identities").fetchone()[0] == 0


def test_state_mismatch_is_rejected(client, ms):
    client.get("/api/auth/microsoft/login", follow_redirects=False)
    response = client.get(
        "/api/auth/microsoft/callback", params={"code": "kod", "state": "cudzy"}, follow_redirects=False
    )
    assert response.headers["location"].endswith("?login_error=STATE_MISMATCH")


def test_callback_without_login_cookie_is_rejected(client, ms):
    response = client.get(
        "/api/auth/microsoft/callback", params={"code": "kod", "state": "x"}, follow_redirects=False
    )
    assert response.headers["location"].endswith("?login_error=STATE_MISMATCH")


def test_consent_denied_by_university_is_reported(client, ms):
    response = client.get(
        "/api/auth/microsoft/callback", params={"error": "consent_required"}, follow_redirects=False
    )
    assert response.headers["location"].endswith("?login_error=MS_DENIED&ms_error=consent_required")


def test_demo_reset_clears_accounts(demo, ms, conn):
    login(demo, ms)
    assert demo.post("/api/demo/reset").status_code == 200
    assert conn.execute("SELECT COUNT(*) FROM auth_sessions").fetchone()[0] == 0
    assert demo.get("/api/me").status_code == 401
