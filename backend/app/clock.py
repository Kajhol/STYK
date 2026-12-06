"""Jedno źródło czasu w aplikacji.

Zasady (FUSION_Concept §4.5 TTL po stronie serwera, §6 daty ISO 8601):
- w kodzie i bazie zawsze datetime z offsetem, przechowywany jako UTC (ISO 8601),
- do wyświetlania konwersja na Europe/Warsaw,
- nigdy ``datetime.now()`` bez strefy; zawsze ``clock.now()``, żeby działał zegar demo (STYK_NOW).
"""

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from app import config

_demo_offset_minutes: int = 0


def demo_offset_minutes() -> int:
    return _demo_offset_minutes


def advance_demo_minutes(delta: int) -> int:
    global _demo_offset_minutes
    _demo_offset_minutes += delta
    return _demo_offset_minutes


def reset_demo_offset() -> None:
    global _demo_offset_minutes
    _demo_offset_minutes = 0


def now() -> datetime:
    """Aktualny czas aplikacji w UTC. Respektuje zegar demo ``STYK_NOW`` i przesunięcie sceniczne."""
    base = parse_iso(config.NOW_OVERRIDE) if config.NOW_OVERRIDE else datetime.now(UTC)
    if _demo_offset_minutes:
        return base + timedelta(minutes=_demo_offset_minutes)
    return base


def parse_iso(value: str) -> datetime:
    """Parsuje ISO 8601 z offsetem i zwraca UTC. Czas bez offsetu jest błędem, nie zgadujemy strefy."""
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        raise ValueError(f"Czas bez strefy/offsetu: {value!r}. Użyj np. 2026-12-06T09:00:00+01:00")
    return parsed.astimezone(UTC)


def to_iso(value: datetime) -> str:
    """Zapis do bazy/API: ISO 8601 w UTC."""
    if value.tzinfo is None:
        raise ValueError("Datetime bez strefy. Użyj clock.now() albo clock.parse_iso().")
    return value.astimezone(UTC).isoformat()


def to_local(value: datetime) -> datetime:
    """Czas do wyświetlenia (Europe/Warsaw)."""
    return value.astimezone(ZoneInfo(config.DISPLAY_TIMEZONE))
