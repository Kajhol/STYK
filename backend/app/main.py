"""Punkt wejścia API STYK.

Nowe endpointy NIE trafiają tutaj, tylko do osobnych plików w app/api/ (patrz app/api/__init__.py).
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from app import clock, config, db
from app.api import api_router
from app.api.errors import install_error_handlers
from app.db import seed


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    conn = db.connect()
    try:
        db.init_db(conn)
        # Pusta baza w trybie demo dostaje bogaty kampus demo, żeby wszystkie ekrany żyły od startu.
        if config.DEMO_MODE and seed.is_empty(conn):
            with db.transaction(conn):
                seed.reset_showcase(conn, seed.seed_time(clock.now()))
    finally:
        conn.close()
    yield


app = FastAPI(title="STYK API", version=config.APP_VERSION, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


install_error_handlers(app)
app.include_router(api_router)


class SpaStaticFiles(StaticFiles):
    """Pliki frontendu + fallback na index.html dla tras Reacta (np. odświeżenie /radar).

    Nieznane ścieżki /api/* zostają zwykłym 404, żeby błąd API nie udawał strony.
    """

    async def get_response(self, path: str, scope):  # type: ignore[override]
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            route = path.replace("\\", "/")  # Starlette podaje ścieżkę z separatorem systemu (Windows: \)
            is_api = route == "api" or route.startswith("api/")
            is_file = "." in route.rsplit("/", 1)[-1]  # brakujący plik (np. .js) to prawdziwe 404
            if exc.status_code != 404 or is_api or is_file:
                raise
            return await super().get_response("index.html", scope)


# Zbudowany frontend (frontend/dist) serwowany pod "/", jeśli istnieje: jeden serwer na demo.
# Musi być zamontowany na końcu, żeby nie przykrywał tras /api i /health.
if config.FRONTEND_DIST.is_dir():
    app.mount("/", SpaStaticFiles(directory=config.FRONTEND_DIST, html=True), name="frontend")
