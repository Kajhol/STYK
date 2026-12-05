"""Konfiguracja z zmiennych środowiskowych (patrz .env.example w katalogu głównym)."""

import os
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]

DATABASE_URL = os.getenv("STYK_DATABASE_URL", "sqlite:///./styk.db")
# Zbudowany frontend (npm run build w frontend/). W dev frontend działa na Vite (:5173).
FRONTEND_DIST = Path(os.getenv("STYK_FRONTEND_DIST", ROOT_DIR / "frontend" / "dist"))
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "STYK_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]
