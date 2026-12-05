"""Punkt wejścia API STYK. Logika silnika trafi do app/engine (osobne taski)."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app import config

app = FastAPI(title="STYK API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


# Zbudowany frontend (frontend/dist) serwowany pod "/", jeśli istnieje: jeden serwer na demo.
# Musi być zamontowany na końcu, żeby nie przykrywał tras /api i /health.
if config.FRONTEND_DIST.is_dir():
    app.mount("/", StaticFiles(directory=config.FRONTEND_DIST, html=True), name="frontend")
