"""Jednolity kształt błędów API (contract/api.md „Błędy”, fixtures/errors.json).

``{"error": {"status": 409, "code": "PLAN_EXPIRED", "message": "...", "details": {...}}}``
``message`` jest po polsku i nadaje się do pokazania użytkownikowi.
"""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

DEFAULT_CODES = {
    400: "VALIDATION",
    401: "UNAUTHENTICATED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    405: "NOT_FOUND",
}
DEFAULT_MESSAGES = {
    400: "Popraw zaznaczone pola.",
    401: "Wybierz konto demo.",
    403: "To Cię nie dotyczy.",
    404: "Nie ma takiego zasobu.",
    405: "Nie ma takiego zasobu.",
}


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, details: dict | None = None) -> None:
        super().__init__(message)
        self.status, self.code, self.message, self.details = status, code, message, details


def validation_error(fields: dict[str, str]) -> ApiError:
    return ApiError(400, "VALIDATION", DEFAULT_MESSAGES[400], {"fields": fields})


def not_found(message: str) -> ApiError:
    return ApiError(404, "NOT_FOUND", message)


def forbidden(message: str) -> ApiError:
    return ApiError(403, "FORBIDDEN", message)


def version_conflict(current_version: int) -> ApiError:
    return ApiError(
        409,
        "VERSION_CONFLICT",
        "Propozycja się zmieniła. Sprawdź nowe warunki i zdecyduj ponownie.",
        {"current_version": current_version},
    )


def body(status: int, code: str, message: str, details: dict | None = None) -> dict:
    error: dict = {"status": status, "code": code, "message": message}
    if details is not None:
        error["details"] = details
    return {"error": error}


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api_error(_: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(body(exc.status, exc.code, exc.message, exc.details), status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        # Błędy typów z Pydantic (np. tekst zamiast liczby). Reguły biznesowe mają własne komunikaty.
        fields = {}
        for error in exc.errors():
            loc = [str(part) for part in error.get("loc", ()) if part not in ("body", "query", "path")]
            fields[".".join(loc) or "body"] = "Nieprawidłowa wartość."
        return JSONResponse(
            body(400, "VALIDATION", DEFAULT_MESSAGES[400], {"fields": fields}), status_code=400
        )

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        status = exc.status_code
        code = DEFAULT_CODES.get(status, "ERROR")
        message = DEFAULT_MESSAGES.get(status, "Coś poszło nie tak. Spróbuj ponownie.")
        return JSONResponse(body(status, code, message), status_code=status, headers=exc.headers)
