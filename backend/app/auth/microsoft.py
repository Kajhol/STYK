"""OIDC z Microsoft Entra ID: kod autoryzacyjny + PKCE, bez dodatkowych zależności.

Przebieg: ``authorize_url`` → Microsoft (u Polsl dalej ADFS uczelni, hasła nie widzimy) →
callback z ``code`` → ``exchange_code`` (bezpośrednio do token endpointu, TLS) → ``verify_claims``.

Podpisu ``id_token`` nie sprawdzamy kluczami JWKS: token przychodzi wprost z token endpointu
Microsoftu przez TLS, w odpowiedzi na nasz sekret i weryfikator PKCE (OpenID Connect Core 1.0,
§3.1.3.7 pkt 6). Sprawdzamy za to ``iss``, ``aud``, ``tid``, ``exp``, ``nonce`` i domenę konta.
"""

from __future__ import annotations

import base64
import hashlib
import json
import secrets
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from app import config

AUTHORITY = "https://login.microsoftonline.com"
SCOPES = "openid profile email"
CLOCK_SKEW = timedelta(minutes=5)

# Domena konta → afiliacja widoczna w odznace. Inne domeny tenanta (np. konta techniczne) odrzucamy.
AFFILIATIONS = {
    "student.polsl.pl": "student",
    "polsl.pl": "staff",
}


class AuthError(Exception):
    """Odmowa logowania. ``code`` trafia do frontendu jako ``?login_error=``."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code, self.message = code, message


@dataclass(frozen=True, slots=True)
class LoginFlow:
    """Jednorazowe sekrety jednego logowania, trzymane w krótkim ciasteczku HttpOnly."""

    state: str
    nonce: str
    verifier: str

    @classmethod
    def new(cls) -> LoginFlow:
        return cls(secrets.token_urlsafe(24), secrets.token_urlsafe(24), secrets.token_urlsafe(48))

    def dump(self) -> str:
        return f"{self.state}.{self.nonce}.{self.verifier}"

    @classmethod
    def load(cls, raw: str | None) -> LoginFlow | None:
        parts = (raw or "").split(".")
        return cls(*parts) if len(parts) == 3 and all(parts) else None


@dataclass(frozen=True, slots=True)
class Identity:
    subject: str  # tid:oid, stabilny w obrębie tenanta (sam sub zależy od aplikacji)
    email: str
    display_name: str
    affiliation: str


def enabled() -> bool:
    return bool(config.MS_CLIENT_ID and config.MS_CLIENT_SECRET)


def _challenge(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def authorize_url(flow: LoginFlow) -> str:
    query = {
        "client_id": config.MS_CLIENT_ID,
        "response_type": "code",
        "redirect_uri": config.MS_REDIRECT_URI,
        "response_mode": "query",
        "scope": SCOPES,
        "state": flow.state,
        "nonce": flow.nonce,
        "code_challenge": _challenge(flow.verifier),
        "code_challenge_method": "S256",
        "prompt": "select_account",
    }
    return f"{AUTHORITY}/{config.MS_TENANT_ID}/oauth2/v2.0/authorize?{urllib.parse.urlencode(query)}"


def exchange_code(code: str, flow: LoginFlow) -> str:
    """Wymienia kod na ``id_token`` (surowy JWT). Access tokenu nie używamy ani nie zapisujemy."""
    form = urllib.parse.urlencode(
        {
            "client_id": config.MS_CLIENT_ID,
            "client_secret": config.MS_CLIENT_SECRET,
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": config.MS_REDIRECT_URI,
            "code_verifier": flow.verifier,
            "scope": SCOPES,
        }
    ).encode("ascii")
    request = urllib.request.Request(
        f"{AUTHORITY}/{config.MS_TENANT_ID}/oauth2/v2.0/token", data=form, method="POST"
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:  # noqa: S310 - stały adres https
            payload = json.load(response)
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        raise AuthError("TOKEN_EXCHANGE_FAILED", "Microsoft nie potwierdził logowania.") from exc
    id_token = payload.get("id_token")
    if not isinstance(id_token, str):
        raise AuthError("TOKEN_EXCHANGE_FAILED", "Microsoft nie zwrócił tokenu tożsamości.")
    return id_token


def decode_claims(id_token: str) -> dict:
    """Środek JWT (base64url → JSON). Ważność sprawdza ``verify_claims``."""
    try:
        payload = id_token.split(".")[1]
        payload += "=" * (-len(payload) % 4)
        claims = json.loads(base64.urlsafe_b64decode(payload))
    except (IndexError, ValueError) as exc:
        raise AuthError("TOKEN_INVALID", "Nieprawidłowy token logowania.") from exc
    if not isinstance(claims, dict):
        raise AuthError("TOKEN_INVALID", "Nieprawidłowy token logowania.")
    return claims


def verify_claims(claims: dict, *, nonce: str, now: datetime) -> Identity:
    """Czysta funkcja: claimy z tokenu → tożsamość albo ``AuthError``. Testowana bez sieci."""
    tenant = config.MS_TENANT_ID
    if claims.get("tid") != tenant:
        raise AuthError("WRONG_TENANT", "Zaloguj się kontem Politechniki Śląskiej.")
    if claims.get("iss") != f"{AUTHORITY}/{tenant}/v2.0":
        raise AuthError("TOKEN_INVALID", "Token wystawił ktoś inny niż Microsoft dla Polsl.")
    if claims.get("aud") != config.MS_CLIENT_ID:
        raise AuthError("TOKEN_INVALID", "Token nie jest przeznaczony dla STYK.")
    if claims.get("nonce") != nonce:
        raise AuthError("TOKEN_INVALID", "Logowanie wygasło albo zostało podmienione. Spróbuj ponownie.")
    exp = claims.get("exp")
    if not isinstance(exp, int | float) or datetime.fromtimestamp(exp, UTC) + CLOCK_SKEW < now:
        raise AuthError("TOKEN_INVALID", "Logowanie wygasło. Spróbuj ponownie.")

    email = str(claims.get("email") or claims.get("preferred_username") or "").strip().lower()
    domain = email.rpartition("@")[2]
    affiliation = AFFILIATIONS.get(domain)
    if "@" not in email or affiliation is None:
        raise AuthError("DOMAIN_NOT_ALLOWED", "Użyj konta @student.polsl.pl albo @polsl.pl.")

    object_id = claims.get("oid") or claims.get("sub")
    if not object_id:
        raise AuthError("TOKEN_INVALID", "Token nie zawiera identyfikatora konta.")
    name = str(claims.get("name") or "").strip() or email.partition("@")[0]
    return Identity(subject=f"{tenant}:{object_id}", email=email, display_name=name, affiliation=affiliation)
