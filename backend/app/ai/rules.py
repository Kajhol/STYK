"""Deterministyczny fallback asystenta: słowa kluczowe, godziny, minuty i kwoty z tekstu (T13).

Działa zawsze, także bez klucza LLM. Wynik to tylko podpowiedź: pola, których reguły nie rozpoznały,
zostają puste i użytkownik uzupełnia je ręcznie. Reguły zwracają wyłącznie wartości z katalogu.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta

from app.ai.catalog import Catalog
from app.ai.text import normalize, words
from app.clock import to_local

# Tag rezultatu -> początki słów (bez ogonków), które go sugerują. Tylko tagi z katalogu są brane pod uwagę.
NEED_KEYWORDS: Mapping[str, tuple[str, ...]] = {
    "wydruk": ("wydru", "druk", "ksero", "skseru", "skan", "notatk"),
    "odbior": ("odbier", "odebra", "odbior", "przynie", "zabra", "zabier", "paczk"),
    "przekazanie": ("przekaz", "podrzu", "dostarcz", "zanie", "oddac", "podac"),
    "zakupy": ("kup", "zakup", "sklep", "bateri", "ladowar", "kabel"),
    "naprawa_odziezy": ("spodn", "zaszy", "zszy", "rozdar", "guzik", "ubran", "kurtk", "nogawk", "cerow"),
    "szycie": ("szyc", "szyj", "maszyn"),
    "nauka_gotowania": ("gotow", "ugotow", "przepis", "obiad", "kuchn"),
    "gotowanie": ("gotuj",),
    "nauka": ("nauk", "uczyc", "naucz", "egzamin", "kolokw", "zadani", "korepet", "powtork"),
    # Fuzje zainteresowań (app/ai/interests.py).
    "outdoor": ("natur", "dwor", "zielen", "spacer", "outdoor", "park", "plener", "swiez"),
    "nauka_jezykow": ("angiel", "jezyk", "konwersac", "niemieck", "hiszpan"),
    "architektura": ("architekt", "budyn", "zabytk"),
}

# Zdolność planu -> początki słów w opisie planu, które ją sugerują (AI-2, ukryte zasoby).
OFFER_KEYWORDS: Mapping[str, tuple[str, ...]] = {
    "odbior": ("ksero", "druk", "bibliotek", "paczk", "wydzial", "sklep", "ide", "wychodz"),
    "zakup": ("sklep", "zakup", "kupi", "market", "biedronk", "zabk"),
    "przekazanie": ("wydzial", "zajeci", "wyklad", "ide", "wychodz"),
    "maszyna_do_szycia": ("szyj", "szyc", "maszyn", "przerabiam", "ubran"),
    "szycie_podstawy": ("szyj", "szyc", "przerabiam", "ubran", "cerow"),
    "nauka_gotowania": ("gotuj", "gotow", "obiad", "kolacj", "kuchn"),
    "nauka_razem": ("ucze", "nauk", "egzamin", "kolokw", "pracowni"),
    "fotografia_plener": ("fotograf", "zdjec", "aparat", "plener"),
    "bieg_konwersacja": ("biegam", "biegac", "bieg", "jogging"),
    "szkic_plener": ("rysuj", "szkic", "rysun"),
}

_HOUR = r"(\d{1,2})(?:[:.](\d{2}))?"
_DEADLINE = re.compile(rf"\b(?:przed|do|najpozniej|na)\s+(?:godz\.?\s*|godzine\s+)?{_HOUR}\b")
_EARLIEST = re.compile(rf"\b(?:od|po|najwczesniej)\s+(?:godz\.?\s*|godzine\s+)?{_HOUR}\b")
_MINUTES = re.compile(r"\b(\d{1,3})\s*(?:min|minut)")
_COST = re.compile(r"\b(\d{1,4})(?:[.,](\d{1,2}))?\s*(?:zl|pln|zlotych|zlote)\b")


@dataclass(frozen=True, slots=True)
class RuleGuess:
    tags: tuple[str, ...] = ()
    service_place_id: str | None = None
    handover_place_id: str | None = None
    earliest_at: datetime | None = None
    deadline_at: datetime | None = None
    service_minutes: int | None = None
    max_cost_grosz: int | None = None


def _matches(tokens: list[str], stems: tuple[str, ...]) -> bool:
    return any(token.startswith(stem) for token in tokens for stem in stems)


def guess_tags(
    text: str, allowed: Mapping[str, object], keywords: Mapping[str, tuple[str, ...]]
) -> tuple[str, ...]:
    tokens = words(text)
    return tuple(tag for tag, stems in keywords.items() if tag in allowed and _matches(tokens, stems))


def _place_stems(place_id: str, label: str) -> set[str]:
    stems = {place_id[:5]}
    stems.update(word[:5] for word in words(label) if len(word) >= 4)
    return stems


def guess_places(text: str, places: Mapping[str, str]) -> list[str]:
    """Punkty w tekście, w kolejności pojawienia się. Remis: więcej trafień, potem trafienie w ID."""
    tokens = words(text)
    found: list[tuple[int, int, int, str]] = []
    for place_id, label in places.items():
        stems = _place_stems(place_id, label)
        positions = [index for index, token in enumerate(tokens) if any(token.startswith(s) for s in stems)]
        if positions:
            id_stem = place_id[:5]
            id_hit = 0 if any(tokens[index].startswith(id_stem) for index in positions) else 1
            found.append((positions[0], -len(positions), id_hit, place_id))
    best_at: dict[int, str] = {}
    for position, _, _, place_id in sorted(found):
        best_at.setdefault(position, place_id)
    return [best_at[position] for position in sorted(best_at)]


def at_local(now: datetime, hour: str, minute: str | None, tomorrow: bool) -> datetime | None:
    h, m = int(hour), int(minute or 0)
    if h > 23 or m > 59:
        return None
    local = to_local(now)
    candidate = local.replace(hour=h, minute=m, second=0, microsecond=0)
    if tomorrow or candidate <= local:
        candidate += timedelta(days=1)
    return candidate


def guess(text: str, catalog: Catalog, now: datetime) -> RuleGuess:
    plain = normalize(text)
    tomorrow = "jutr" in plain
    places = guess_places(text, catalog.places)
    deadline = _DEADLINE.search(plain)
    earliest = _EARLIEST.search(plain)
    minutes = _MINUTES.search(plain)
    cost = _COST.search(plain)
    return RuleGuess(
        tags=guess_tags(text, catalog.need_tags, NEED_KEYWORDS),
        service_place_id=places[0] if places else None,
        handover_place_id=places[1] if len(places) > 1 else None,
        earliest_at=at_local(now, *earliest.groups(), tomorrow) if earliest else None,
        deadline_at=at_local(now, *deadline.groups(), tomorrow) if deadline else None,
        service_minutes=int(minutes.group(1)) if minutes else None,
        max_cost_grosz=int(cost.group(1)) * 100 + int((cost.group(2) or "0").ljust(2, "0")) if cost else None,
    )
