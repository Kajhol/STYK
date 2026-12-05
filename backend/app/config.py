"""Konfiguracja z zmiennych środowiskowych (patrz .env.example w katalogu głównym)."""

import os
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]

DATABASE_URL = os.getenv("STYK_DATABASE_URL", "sqlite:///./styk.db")
FRONTEND_DIR = Path(os.getenv("STYK_FRONTEND_DIR", ROOT_DIR / "frontend"))
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "STYK_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]
