"""Normalizacja polskiego tekstu do reguł: małe litery, bez ogonków, pojedyncze spacje."""

from __future__ import annotations

import re
import unicodedata

# NFKD nie rozkłada „ł”, więc mapujemy je ręcznie.
_SPECIAL = str.maketrans({"ł": "l", "Ł": "l"})
_SPACES = re.compile(r"\s+")


def normalize(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text.translate(_SPECIAL).lower())
    plain = "".join(char for char in decomposed if not unicodedata.combining(char))
    return _SPACES.sub(" ", plain).strip()


def words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", normalize(text))
