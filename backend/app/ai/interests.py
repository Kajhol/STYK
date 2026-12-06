"""Fuzja zainteresowań: dwa różne zainteresowania, jedna wspólna aktywność (np. fotografia + natura).

To nie jest osobny silnik. Para zainteresowań to zwykłe wymaganie tagu w trybie Together:
gospodarz robi swoje (np. fotografuje w plenerze) i udostępnia zdolność ``capability``, a druga
osoba wpisuje potrzebę z tagiem ``guest_tag`` (np. „chcę wyjść na dwór”). Dopasowanie, miejsce
z katalogu, czas, limit minut i obustronną zgodę liczy i pilnuje ``app.engine`` jak dla każdej fuzji.

- ``PAIRS``: jawna, przeglądana w PR tabela par. Tylko te pary trafiają do ``tag_requirements``
  (seed), więc tylko one mogą dać dopasowanie.
- ``suggest_pair``: LLM może zaproponować nazwę i opis dla NOWEJ pary. Taka propozycja nigdy nie
  jest zapisywana ani używana w dopasowaniach; wraca z ``review_required`` do przeglądu przez zespół.
  Bez klucza (albo gdy odpowiedź nie przejdzie walidacji) działa reguła, demo nie pada (T13).
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass

from app.ai import llm
from app.ai.explain import BANNED
from app.ai.text import normalize
from app.engine.model import Need, Plan

TITLE_LENGTH = 60
DESCRIPTION_LENGTH = 200
MAX_PLACES = 3


@dataclass(frozen=True, slots=True)
class InterestPair:
    host_tag: str  # czynność gospodarza (action_tag planu Together)
    guest_tag: str  # tag potrzeby drugiej osoby
    capability: dict  # zdolność, którą gospodarz udostępnia (jak w presetach)
    title: str  # nazwa wspólnej aktywności pokazywana obu stronom
    reason: str  # co trzeba uzgodnić / jak to wygląda


PAIRS: tuple[InterestPair, ...] = (
    InterestPair(
        "fotografia",
        "outdoor",
        {
            "tag": "fotografia_plener",
            "type": "SKILL",
            "label": "Wspólne wyjście w plener z aparatem",
            "quantity": 2,
            "conditions": "Tylko miejsca publiczne; zdjęcia innych osób wyłącznie za ich zgodą",
        },
        "Fotografia w naturze",
        "Ktoś i tak idzie fotografować w plener, a Ty chcesz wyjść na dwór: idziecie razem.",
    ),
    InterestPair(
        "bieganie",
        "nauka_jezykow",
        {
            "tag": "bieg_konwersacja",
            "type": "SKILL",
            "label": "Spokojny bieg z rozmową po angielsku",
            "quantity": 2,
            "conditions": "Tempo konwersacyjne, trasa wokół kampusu",
        },
        "Bieg z konwersacją",
        "Ktoś i tak biega, a Ty chcesz poćwiczyć język: rozmawiacie w biegu.",
    ),
    InterestPair(
        "rysunek",
        "architektura",
        {
            "tag": "szkic_plener",
            "type": "SKILL",
            "label": "Wspólne szkicowanie budynków kampusu",
            "quantity": 3,
            "conditions": "Własny szkicownik",
        },
        "Szkicowanie kampusu",
        "Ktoś i tak rysuje w plenerze, a Ciebie ciekawi architektura: szkicujecie budynki razem.",
    ),
)


def tag_requirements(pairs: Iterable[InterestPair] = PAIRS) -> list[tuple[str, str]]:
    """Wiersze do ``tag_requirements``: potrzeba z ``guest_tag`` wymaga zdolności z pary."""
    return [(pair.guest_tag, pair.capability["tag"]) for pair in pairs]


def pair_for(plan: Plan, need: Need, pairs: Iterable[InterestPair] = PAIRS) -> InterestPair | None:
    """Para, która łączy ten plan z tą potrzebą, albo ``None``. Wykonalność sprawdza silnik osobno."""
    offered = {capability.tag for capability in plan.capabilities}
    for pair in pairs:
        if pair.guest_tag in need.required_tags and pair.capability["tag"] in offered:
            return pair
    return None


# --- Propozycje nowych par (LLM) -------------------------------------------------------------------

SYSTEM = (
    "Jesteś asystentem aplikacji STYK na kampusie. Dostajesz dwa różne zainteresowania dwóch studentów."
    " Zaproponuj JEDNĄ prostą, bezpieczną, niskobudżetową wspólną aktywność, która łączy oba: krótką nazwę"
    " (do 40 znaków) i jedno zdanie opisu (do 160 znaków), po polsku. Miejsca wybieraj tylko z listy"
    " publicznych punktów (najwyżej 3) albo zwróć pustą listę. Bez obietnic, przyjaźni, oszczędności"
    " i bez presji; to tylko propozycja do przejrzenia przez zespół."
)


@dataclass(frozen=True, slots=True)
class PairSuggestion:
    host_tag: str
    guest_tag: str
    title: str
    description: str
    place_ids: tuple[str, ...]
    source: str  # "table" (para już jest w tabeli), "llm" albo "rules"
    known: bool  # True = para jest w PAIRS i działa w dopasowaniach


def schema(places: Mapping[str, str]) -> dict:
    return {
        "type": "object",
        "properties": {
            "title": {"type": "string"},
            "description": {"type": "string"},
            "place_ids": {"type": "array", "items": {"type": "string", "enum": sorted(places) or [""]}},
        },
        "required": ["title", "description", "place_ids"],
        "additionalProperties": False,
    }


def _clean(text: str) -> str:
    return " ".join(text.split())


def _valid(data: dict, places: Mapping[str, str]) -> bool:
    title, description = _clean(str(data.get("title", ""))), _clean(str(data.get("description", "")))
    if not title or len(title) > TITLE_LENGTH or not description or len(description) > DESCRIPTION_LENGTH:
        return False
    plain = normalize(f"{title} {description}")
    if any(stem in plain for stem in BANNED):
        return False
    place_ids = data.get("place_ids", [])
    return (
        isinstance(place_ids, list) and len(place_ids) <= MAX_PLACES and all(p in places for p in place_ids)
    )


def _label(tag: str) -> str:
    return tag.replace("_", " ")


def suggest_pair(
    interest_a: str,
    interest_b: str,
    places: Mapping[str, str],
    complete: llm.JsonCompleter = llm.complete_json,
    pairs: Iterable[InterestPair] = PAIRS,
) -> PairSuggestion:
    """Nazwa i opis wspólnej aktywności dla dwóch zainteresowań. Nigdy nie zmienia dopasowań."""
    a, b = interest_a.strip(), interest_b.strip()
    for pair in pairs:
        if {pair.host_tag, pair.guest_tag} == {a, b}:
            return PairSuggestion(pair.host_tag, pair.guest_tag, pair.title, pair.reason, (), "table", True)
    data = complete(SYSTEM, f"Zainteresowanie 1: {a}\nZainteresowanie 2: {b}", schema(places))
    if data is not None and _valid(data, places):
        return PairSuggestion(
            a,
            b,
            _clean(data["title"]),
            _clean(data["description"]),
            tuple(dict.fromkeys(data["place_ids"])),
            "llm",
            False,
        )
    title = f"{_label(a).capitalize()} + {_label(b)}"[:TITLE_LENGTH]
    description = f"Wspólna aktywność łącząca: {_label(a)} i {_label(b)}. Do uzgodnienia i przeglądu."
    return PairSuggestion(a, b, title, description[:DESCRIPTION_LENGTH], (), "rules", False)
