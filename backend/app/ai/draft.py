"""AI-1: luźny opis → szkic potrzeby do potwierdzenia (FUSION_Concept §4.1, §10, §12).

Kolejność:
1. Reguły (``rules.guess``) zawsze, deterministycznie.
2. LLM (jeśli jest klucz) dostaje tekst i zamknięty katalog; jego odpowiedź przechodzi walidację:
   tylko znane tagi, tryby i miejsca, godziny w formacie HH:MM, minuty 1–240, kwota 0–300 zł.
3. Scalenie: poprawne pola z LLM nadpisują reguły, reszta zostaje z reguł albo z wartości domyślnych.

``filled_by`` mówi uczciwie, skąd jest każde pole (``llm``, ``rules`` albo ``default``), żeby UI
oznaczyło podpowiedzi. Szkic nie jest zapisywany: użytkownik poprawia go i wysyła POST /api/needs.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta

from app.ai import llm, rules
from app.ai.catalog import Catalog
from app.clock import to_local
from app.engine.model import Mode

DEFAULT_WINDOW = timedelta(hours=3)
DEFAULT_SERVICE_MINUTES = 10
MAX_SERVICE_MINUTES = 240
MAX_COST_GROSZ = 30_000  # 300 zł, jak limit w formularzu potrzeby
TITLE_LENGTH = 120
MODES = [mode.value for mode in Mode]

SYSTEM = (
    "Jesteś asystentem aplikacji STYK, która łączy studentów: ktoś i tak coś robi (idzie na ksero, szyje,"
    " gotuje), a inni mogą dołączyć z drobną potrzebą. Zamień opis potrzeby na szkic formularza."
    " Wybieraj wyłącznie wartości z podanych list. Jeśli czegoś nie wiadomo z opisu, zostaw pusty tekst,"
    " pustą listę albo 0; nie zgaduj. Godziny podawaj jako HH:MM czasu lokalnego (Europe/Warsaw)."
    " Tytuł: krótki rezultat po polsku, bez kodów odbioru, haseł, danych płatniczych i adresów prywatnych."
)


@dataclass(frozen=True, slots=True)
class NeedDraft:
    title: str
    required_tags: tuple[str, ...]
    allowed_modes: tuple[Mode, ...]
    service_place_id: str | None
    handover_place_id: str | None
    earliest_at: datetime
    deadline_at: datetime
    service_minutes: int
    max_cost_grosz: int
    source: str  # "llm" albo "rules"
    filled_by: dict[str, str] = field(default_factory=dict)


def schema(catalog: Catalog) -> dict:
    places = ["", *catalog.places]
    return {
        "type": "object",
        "properties": {
            "title": {"type": "string"},
            "required_tags": {"type": "array", "items": {"type": "string", "enum": list(catalog.need_tags)}},
            "allowed_modes": {"type": "array", "items": {"type": "string", "enum": MODES}},
            "service_place_id": {"type": "string", "enum": places},
            "handover_place_id": {"type": "string", "enum": places},
            "day": {"type": "string", "enum": ["today", "tomorrow"]},
            "earliest_time": {"type": "string"},
            "deadline_time": {"type": "string"},
            "service_minutes": {"type": "integer"},
            "max_cost_zl": {"type": "number"},
        },
        "required": [
            "title",
            "required_tags",
            "allowed_modes",
            "service_place_id",
            "handover_place_id",
            "day",
            "earliest_time",
            "deadline_time",
            "service_minutes",
            "max_cost_zl",
        ],
        "additionalProperties": False,
    }


def prompt(text: str, catalog: Catalog, now: datetime) -> str:
    tags = ", ".join(catalog.need_tags)
    places = "; ".join(f"{place_id} = {label}" for place_id, label in catalog.places.items())
    local = to_local(now)
    return (
        f"Teraz: {local:%Y-%m-%d %H:%M} (Europe/Warsaw).\n"
        f"Tagi potrzeb: {tags}.\n"
        "Tryby: ALONG = ktoś zrobi to po drodze (odbiór, przekazanie, zakup);"
        " TOGETHER = wspólne użycie sprzętu lub umiejętności na miejscu.\n"
        f"Publiczne punkty kampusu: {places}.\n"
        "service_place_id: gdzie trzeba coś odebrać lub zrobić;"
        " handover_place_id: gdzie oddać (tylko po drodze).\n"
        f"Opis potrzeby: {text}"
    )


def _time(value: object, day: object, now: datetime) -> datetime | None:
    if not isinstance(value, str) or ":" not in value:
        return None
    hour, _, minute = value.strip().partition(":")
    if not (hour.isdigit() and minute.isdigit()):
        return None
    return rules.at_local(now, hour, minute, day == "tomorrow")


def _from_llm(data: dict, catalog: Catalog, now: datetime) -> dict:
    """Tylko pola, które przeszły walidację. Wszystko spoza katalogu jest odrzucane."""
    valid: dict = {}
    title = data.get("title")
    if isinstance(title, str) and title.strip():
        valid["title"] = title.strip()[:TITLE_LENGTH]
    tags = tuple(sorted({tag for tag in data.get("required_tags") or () if tag in catalog.need_tags}))
    if tags:
        valid["required_tags"] = tags
    modes = sorted({mode for mode in data.get("allowed_modes") or () if mode in MODES})
    if modes:
        valid["allowed_modes"] = tuple(Mode(mode) for mode in modes)
    for name in ("service_place_id", "handover_place_id"):
        if data.get(name) in catalog.places:
            valid[name] = data[name]
    for name, key in (("earliest_at", "earliest_time"), ("deadline_at", "deadline_time")):
        value = _time(data.get(key), data.get("day"), now)
        if value is not None:
            valid[name] = value
    minutes = data.get("service_minutes")
    if isinstance(minutes, int) and 1 <= minutes <= MAX_SERVICE_MINUTES:
        valid["service_minutes"] = minutes
    cost = data.get("max_cost_zl")
    if isinstance(cost, int | float) and 0 < cost * 100 <= MAX_COST_GROSZ:
        valid["max_cost_grosz"] = round(cost * 100)
    return valid


def _from_rules(guess: rules.RuleGuess, catalog: Catalog) -> dict:
    found: dict = {}
    if guess.tags:
        found["required_tags"] = tuple(sorted(guess.tags))
        found["allowed_modes"] = tuple(sorted(catalog.modes_for(guess.tags)))
    for name in ("service_place_id", "handover_place_id", "earliest_at", "deadline_at"):
        if getattr(guess, name) is not None:
            found[name] = getattr(guess, name)
    if "service_place_id" not in found:
        # Czynność stacjonarna (np. szycie) ma jeden publiczny punkt: bierzemy go z presetu tagu.
        place_id = next(
            (catalog.tag_places[tag] for tag in sorted(guess.tags) if tag in catalog.tag_places), None
        )
        if place_id is not None:
            found["service_place_id"] = place_id
    if guess.service_minutes is not None and 1 <= guess.service_minutes <= MAX_SERVICE_MINUTES:
        found["service_minutes"] = guess.service_minutes
    if guess.max_cost_grosz is not None and 0 < guess.max_cost_grosz <= MAX_COST_GROSZ:
        found["max_cost_grosz"] = guess.max_cost_grosz
    return found


def draft_need(
    text: str, catalog: Catalog, now: datetime, complete: llm.JsonCompleter | None = None
) -> NeedDraft:
    cleaned = " ".join(text.split())
    values: dict = {}
    filled_by: dict[str, str] = {}
    for name, value in _from_rules(rules.guess(cleaned, catalog, now), catalog).items():
        values[name], filled_by[name] = value, "rules"

    source = "rules"
    answer = complete(SYSTEM, prompt(cleaned, catalog, now), schema(catalog)) if complete else None
    if answer is not None:
        source = "llm"
        for name, value in _from_llm(answer, catalog, now).items():
            values[name], filled_by[name] = value, "llm"

    if "title" not in values:
        values["title"], filled_by["title"] = cleaned[:TITLE_LENGTH], "rules"
    defaults = {
        "title": "",
        "required_tags": (),
        "allowed_modes": tuple(sorted(Mode)),
        "service_place_id": None,
        "handover_place_id": None,
        "earliest_at": now,
        "deadline_at": now + DEFAULT_WINDOW,
        "service_minutes": DEFAULT_SERVICE_MINUTES,
        "max_cost_grosz": 0,
    }
    # Okno musi mieć sens: początek przed końcem i koniec w przyszłości; inaczej wartości domyślne.
    earliest, deadline = values.get("earliest_at", now), values.get("deadline_at")
    if deadline is not None and (deadline <= earliest or deadline <= now):
        values.pop("deadline_at"), filled_by.pop("deadline_at")
    latest = values.get("deadline_at", earliest + DEFAULT_WINDOW)
    if "earliest_at" in values and values["earliest_at"] >= latest:
        values.pop("earliest_at"), filled_by.pop("earliest_at")
    if "deadline_at" not in values and "earliest_at" in values:
        defaults["deadline_at"] = values["earliest_at"] + DEFAULT_WINDOW
    if values.get("handover_place_id") == values.get("service_place_id"):
        values.pop("handover_place_id", None), filled_by.pop("handover_place_id", None)

    merged = defaults | values
    for name in defaults:
        filled_by.setdefault(name, "default")
    return NeedDraft(**merged, source=source, filled_by=dict(sorted(filled_by.items())))
