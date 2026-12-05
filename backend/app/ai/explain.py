"""AI-3: wynik silnika opowiedziany ludzkim zdaniem, z walidatorem liczb (FUSION_Concept §4.2, §8, zasada 7).

LLM dostaje wyłącznie fakty policzone przez silnik (delta, trasa bazowa, limit, imiona, powody odrzucenia)
i ma je streścić w 1–2 zdaniach. Tekst przechodzi ``validate``:
- każda liczba w tekście musi występować w faktach (nie ma zmyślonych minut ani osób),
- minuty muszą być nazwane szacunkiem („szacunkowo”, „szacowany”),
- bez zakazanych twierdzeń (oszczędności, CO2, przyjaźń, gwarancje, etykiety typu „dłużnik”).
Jeśli walidacja nie przejdzie albo LLM jest wyłączony, zwracamy deterministyczny opis z danych silnika.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass

from app.ai import llm
from app.ai.text import normalize

MAX_TEXT = 400
MAX_REJECTED = 3

SYSTEM = (
    "Jesteś asystentem aplikacji STYK. Streść gospodarzowi planu wynik dopasowania w 1–2 krótkich,"
    " życzliwych zdaniach po polsku. Używaj wyłącznie podanych faktów i liczb; nie dodawaj nowych."
    " Minuty zawsze nazywaj szacunkiem (np. „szacunkowo +6 min”). Nie pisz o oszczędzaniu czasu,"
    " pieniędzy ani CO2, o przyjaźni, gwarancjach ani o tym, że ktoś coś komuś jest winien."
    " Przypomnij, że decyzja należy do gospodarza."
)

# Początki słów (bez ogonków), których nie wolno użyć w komunikacie (zasada 7 z CLAUDE.md).
BANNED = ("oszczedz", "zaoszczedz", "co2", "przyjazn", "przyjaci", "gwarant", "dluzn", "samotn", "swiatow")
_NUMBER = re.compile(r"\d+")
_ESTIMATE = ("szacun", "szacow", "okolo")


@dataclass(frozen=True, slots=True)
class Explanation:
    text: str
    source: str  # "llm" albo "engine"
    facts: dict


def _names(option: dict) -> list[str]:
    return [need["requester"]["display_name"] for need in option["needs"]]


def facts(matches: dict) -> dict:
    """Fakty z odpowiedzi ``matching.plan_matches``: tylko to, co policzył silnik."""
    best = matches["best"]
    found: dict = {
        "tryb": "po drodze" if matches["mode"] == "ALONG" else "razem",
        "limit_minut": matches["extra_budget_minutes"],
        "przeszukane_kombinacje": matches["searched"]["subsets"],
    }
    if best is not None:
        found["najlepsza_paczka"] = {
            "liczba_potrzeb": len(best["need_ids"]),
            "osoby": _names(best),
            "dodatkowe_minuty_szacunek": best["delta_minutes"],
            "minuty_bez_fuzji": best["baseline_minutes"],
            "minuty_z_fuzja": best["proposed_minutes"],
            "opis_silnika": best["explanation"],
        }
    found["poza_paczka"] = [
        {"osoba": item["need"]["requester"]["display_name"], "powod": item["reason"]}
        for item in matches["rejected"][:MAX_REJECTED]
    ]
    return found


def _allowed_numbers(value: object) -> set[str]:
    if isinstance(value, bool):
        return set()
    if isinstance(value, int):
        return {str(value)}
    if isinstance(value, str):
        return set(_NUMBER.findall(value))
    if isinstance(value, dict):
        return set().union(*(_allowed_numbers(v) for v in value.values())) if value else set()
    if isinstance(value, list):
        return set().union(*(_allowed_numbers(v) for v in value)) if value else set()
    return set()


def validate(text: str, known: dict) -> list[str]:
    """Lista problemów; pusta = tekst można pokazać."""
    problems = []
    if not text.strip() or len(text) > MAX_TEXT:
        problems.append("długość")
    invented = set(_NUMBER.findall(text)) - _allowed_numbers(known)
    if invented:
        problems.append(f"liczby spoza danych silnika: {', '.join(sorted(invented))}")
    plain = normalize(text)
    if "min" in plain and not any(word in plain for word in _ESTIMATE):
        problems.append("minuty bez słowa „szacunkowo”")
    banned = [stem for stem in BANNED if stem in plain]
    if banned:
        problems.append(f"zakazane sformułowania: {', '.join(banned)}")
    return problems


def _count(n: int) -> str:
    if n == 1:
        return "1 potrzeba"
    return f"{n} potrzeby" if n % 10 in (2, 3, 4) and n % 100 not in (12, 13, 14) else f"{n} potrzeb"


def engine_text(known: dict) -> str:
    """Deterministyczny opis z faktów; zawsze poprawny, używany bez LLM i po odrzuconej walidacji."""
    best = known.get("najlepsza_paczka")
    if best is None:
        text = "Na razie nic nie pasuje do Twojego planu. Gdy pojawi się zgodna potrzeba, zobaczysz ją tutaj."
    else:
        text = (
            f"Najlepsza paczka: {_count(best['liczba_potrzeb'])} ({', '.join(best['osoby'])}),"
            f" szacunkowo +{best['dodatkowe_minuty_szacunek']} min przy limicie {known['limit_minut']} min."
            f" {best['opis_silnika']}"
        )
    for item in known["poza_paczka"][:1]:
        text += f" {item['osoba']}: {item['powod']}"
    return text.strip()[:MAX_TEXT]


def explain(matches: dict, complete: llm.JsonCompleter | None = None) -> Explanation:
    known = facts(matches)
    if complete is not None and known.get("najlepsza_paczka") is not None:
        schema = {
            "type": "object",
            "properties": {"text": {"type": "string"}},
            "required": ["text"],
            "additionalProperties": False,
        }
        answer = complete(SYSTEM, f"Fakty (JSON): {json.dumps(known, ensure_ascii=False)}", schema)
        text = answer.get("text") if answer else None
        if isinstance(text, str) and not validate(text, known):
            return Explanation(text.strip(), "llm", known)
    return Explanation(engine_text(known), "engine", known)
