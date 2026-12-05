"""Walidacja reguł biznesowych z komunikatami po polsku przy konkretnych polach (400 VALIDATION)."""

from __future__ import annotations

import re
from datetime import datetime

from app import clock
from app.api.errors import validation_error

TAG_PATTERN = re.compile(r"^[a-z0-9_]{1,40}$")
TIME_HINT = "Podaj datę z godziną i strefą, np. 2026-12-06T10:15:00+01:00."


class Fields:
    """Zbiera błędy pól i zgłasza je naraz, żeby formularz pokazał wszystko za jednym razem."""

    def __init__(self) -> None:
        self.errors: dict[str, str] = {}

    def add(self, field: str, message: str) -> None:
        self.errors.setdefault(field, message)

    def check(self, condition: bool, field: str, message: str) -> bool:
        if not condition:
            self.add(field, message)
        return condition

    def time(self, field: str, value: str | None) -> datetime | None:
        if value is None:
            return None
        try:
            return clock.parse_iso(value)
        except ValueError:
            self.add(field, TIME_HINT)
            return None

    def text(self, field: str, value: str | None, message: str, max_length: int = 120) -> str:
        cleaned = (value or "").strip()
        self.check(bool(cleaned), field, message)
        self.check(len(cleaned) <= max_length, field, f"Maksymalnie {max_length} znaków.")
        return cleaned

    def between(self, field: str, value: int | None, low: int, high: int, message: str) -> None:
        if value is not None:
            self.check(low <= value <= high, field, message)

    def raise_if_any(self) -> None:
        if self.errors:
            raise validation_error(self.errors)
