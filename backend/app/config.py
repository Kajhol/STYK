"""Konfiguracja ze zmiennych środowiskowych (patrz .env.example w katalogu głównym).

Kolejność: zmienne ustawione w systemie/terminalu > plik ``.env`` w katalogu głównym > domyślne.
Wartości czytane są przy imporcie. W testach podmieniaj je przez monkeypatch na module,
np. ``monkeypatch.setattr(config, "NOW_OVERRIDE", "...")``.
"""

import os
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"


def load_dotenv(path: Path) -> None:
    """Minimalny loader ``KLUCZ=wartość`` (bez zależności). Nie nadpisuje zmiennych już ustawionych."""
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip("\"'"))


if not os.getenv("STYK_SKIP_DOTENV"):
    load_dotenv(ROOT_DIR / ".env")

APP_VERSION = "0.1.0"

# SQLite: "sqlite:///./styk.db" (ścieżka względem katalogu backend/) albo "sqlite:///C:/abs/styk.db".
DATABASE_URL = os.getenv("STYK_DATABASE_URL", "sqlite:///./styk.db")

# Zbudowany frontend (npm run build w frontend/). W dev frontend działa na Vite (:5173).
FRONTEND_DIST = Path(os.getenv("STYK_FRONTEND_DIST", ROOT_DIR / "frontend" / "dist"))

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("STYK_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if origin.strip()
]

# Tryb demonstracyjny: dane są syntetyczne (seed) i UI musi to jawnie pokazywać (FUSION_Concept §0, §9).
DEMO_MODE = os.getenv("STYK_DEMO_MODE", "1").strip().lower() not in {"0", "false", "no", ""}

# Zegar aplikacji. Pusty = czas rzeczywisty. Na demo ustaw stałą chwilę (ISO 8601 z offsetem),
# np. 2026-12-06T08:00:00+01:00, żeby scenariusze demo liczone względem T nie wygasły (FUSION_Concept §9).
NOW_OVERRIDE = os.getenv("STYK_NOW", "").strip()

# Strefa wyświetlania. Przechowujemy UTC, wyświetlamy Europe/Warsaw (FUSION_Concept §6).
DISPLAY_TIMEZONE = "Europe/Warsaw"

# Opcjonalny klucz LLM (tylko podpowiadanie tagów z opisu).
# Aplikacja MUSI działać bez niego (fallback ręczny, T13).
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "").strip()
# Model i limit czasu asystenta (app/ai). Po przekroczeniu czasu asystent wraca do reguł.
# Domyślnie krótko i bez ponowień: na scenie lepiej od razu pokazać reguły niż czekać na wolne Wi-Fi.
LLM_MODEL = os.getenv("STYK_LLM_MODEL", "claude-opus-5-5").strip()
LLM_TIMEOUT_SECONDS = float(os.getenv("STYK_LLM_TIMEOUT_SECONDS", "6"))
LLM_MAX_RETRIES = int(os.getenv("STYK_LLM_MAX_RETRIES", "0"))

# Logowanie kontem uczelnianym przez Microsoft Entra ID (OIDC, kod autoryzacyjny + PKCE).
# Bez STYK_MS_CLIENT_ID logowanie jest wyłączone i wszystko działa na kontach demo (T13).
# Domyślny tenant to Politechnika Śląska (student.polsl.pl i polsl.pl, federacja przez adfs.polsl.pl).
MS_CLIENT_ID = os.getenv("STYK_MS_CLIENT_ID", "").strip()
MS_CLIENT_SECRET = os.getenv("STYK_MS_CLIENT_SECRET", "").strip()
MS_TENANT_ID = os.getenv("STYK_MS_TENANT_ID", "ab840be7-206b-432c-bd22-4c20fdc1b261").strip()
MS_REDIRECT_URI = os.getenv(
    "STYK_MS_REDIRECT_URI", "http://localhost:8000/api/auth/microsoft/callback"
).strip()
# Dokąd wraca przeglądarka po logowaniu (dev: Vite; demo z jednego serwera: http://localhost:8000/).
APP_URL = os.getenv("STYK_APP_URL", "http://localhost:5173/ustawienia").strip()
