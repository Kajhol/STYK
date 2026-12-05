"""Logowanie kontem Polsl przez Microsoft i sesja (contract: /api/auth..., /api/me).

- ``GET /api/auth/providers``: czy logowanie Microsoft jest skonfigurowane (frontend pokazuje przycisk),
- ``GET /api/auth/microsoft/login``: przekierowanie do Microsoftu (u Polsl dalej ADFS uczelni),
- ``GET /api/auth/microsoft/callback``: wymiana kodu, konto zakładane raz, sesja w ciasteczku HttpOnly,
  powrót do aplikacji (``STYK_APP_URL``) z ``?login=ok`` albo ``?login_error=KOD``,
- ``POST /api/auth/logout``, ``GET /api/me``.

Bez ``STYK_MS_CLIENT_ID`` logowanie jest wyłączone, a aplikacja działa na kontach demo (T13).
Zalogowany student dostaje odznakę z ``verification`` (benefit, nie warunek korzystania z apki).
"""

from __future__ import annotations

import urllib.parse
from typing import Annotated

from fastapi import APIRouter, Cookie, Request
from fastapi.responses import RedirectResponse, Response

from app import clock, config, db
from app.api.deps import SESSION_COOKIE, Actor, Conn
from app.api.errors import ApiError
from app.auth import microsoft
from app.db import accounts, seed

router = APIRouter(tags=["auth"])

FLOW_COOKIE = "styk_ms_flow"
FLOW_PATH = "/api/auth/microsoft"
FLOW_MAX_AGE = 600  # 10 min na przejście przez stronę logowania


def _secure() -> bool:
    return config.MS_REDIRECT_URI.startswith("https://")


def _back_to_app(**params: str) -> RedirectResponse:
    query = urllib.parse.urlencode(params)
    response = RedirectResponse(f"{config.APP_URL}?{query}", status_code=302)
    response.delete_cookie(FLOW_COOKIE, path=FLOW_PATH)
    return response


@router.get("/auth/providers")
def providers() -> dict:
    return {"microsoft": microsoft.enabled(), "demo": config.DEMO_MODE}


@router.get("/auth/microsoft/login")
def microsoft_login() -> RedirectResponse:
    if not microsoft.enabled():
        raise ApiError(404, "AUTH_DISABLED", "Logowanie kontem Polsl nie jest włączone. Użyj konta demo.")
    flow = microsoft.LoginFlow.new()
    response = RedirectResponse(microsoft.authorize_url(flow), status_code=302)
    response.set_cookie(
        FLOW_COOKIE,
        flow.dump(),
        max_age=FLOW_MAX_AGE,
        path=FLOW_PATH,
        httponly=True,
        samesite="lax",
        secure=_secure(),
    )
    return response


@router.get("/auth/microsoft/callback")
def microsoft_callback(
    request: Request,
    conn: Conn,
    styk_ms_flow: Annotated[str | None, Cookie()] = None,
) -> RedirectResponse:
    if not microsoft.enabled():
        raise ApiError(404, "AUTH_DISABLED", "Logowanie kontem Polsl nie jest włączone. Użyj konta demo.")
    params = request.query_params
    if params.get("error"):
        # np. access_denied albo consent_required, gdy uczelnia wymaga zgody administratora
        return _back_to_app(login_error="MS_DENIED", ms_error=params["error"])

    flow = microsoft.LoginFlow.load(styk_ms_flow)
    code = params.get("code")
    if flow is None or not code or params.get("state") != flow.state:
        return _back_to_app(login_error="STATE_MISMATCH")

    now = clock.now()
    try:
        claims = microsoft.decode_claims(microsoft.exchange_code(code, flow))
        identity = microsoft.verify_claims(claims, nonce=flow.nonce, now=now)
    except microsoft.AuthError as exc:
        return _back_to_app(login_error=exc.code)

    with db.transaction(conn):
        user = accounts.upsert_identity(conn, identity, seed.COMMUNITY, now)
        token = accounts.create_session(conn, user.id, now)

    response = _back_to_app(login="ok")
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=int(accounts.SESSION_TTL.total_seconds()),
        path="/",
        httponly=True,
        samesite="lax",
        secure=_secure(),
    )
    return response


@router.post("/auth/logout")
def logout(conn: Conn, response: Response, styk_session: Annotated[str | None, Cookie()] = None) -> dict:
    if styk_session:
        with db.transaction(conn):
            accounts.delete_session(conn, styk_session)
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"ok": True}


@router.get("/me")
def me(conn: Conn, actor: Actor) -> dict:
    return {
        "id": actor.id,
        "display_name": actor.display_name,
        "verification": accounts.verification(conn, actor.id),
    }
