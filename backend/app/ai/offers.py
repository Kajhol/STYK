"""AI-2: ukryte zasoby — co jeszcze gospodarz może zaoferować w planie (FUSION_Concept §3, §4.1).

Przykład: „Idę na ksero do biblioteki” → „możesz też odebrać czyjś wydruk”. Podpowiedzi to wyłącznie
zdolności z katalogu, których plan jeszcze nie ma. Żadna nie jest dodawana sama: gospodarz klika
„dodaj” albo „pomiń”, a dopiero zatwierdzone trafiają do ``capability_tags`` w POST /api/plans.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass

from app.ai import llm, rules
from app.ai.catalog import Catalog
from app.engine.model import CapabilityType

MAX_HINTS = 3
REASON_LENGTH = 120

SYSTEM = (
    "Jesteś asystentem aplikacji STYK. Gospodarz opisuje, co i tak robi (plan). Wskaż, które zasoby"
    " z podanej listy mógłby przy okazji zaoferować innym studentom, bez dodatkowego wysiłku ponad"
    " drobny przystanek albo kilka minut. Wybieraj tylko tagi z listy, najwyżej 3, i dla każdego podaj"
    " jedno krótkie, życzliwe uzasadnienie po polsku (do 100 znaków), bez obietnic i bez presji."
    " Jeśli nic nie pasuje, zwróć pustą listę."
)


@dataclass(frozen=True, slots=True)
class Hint:
    tag: str
    label: str
    type: CapabilityType
    conditions: str
    reason: str


@dataclass(frozen=True, slots=True)
class Hints:
    hints: tuple[Hint, ...]
    source: str  # "llm" albo "rules"


def schema(catalog: Catalog, offered: Iterable[str]) -> dict:
    tags = [tag for tag in catalog.capabilities if tag not in set(offered)]
    return {
        "type": "object",
        "properties": {
            "hints": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "tag": {"type": "string", "enum": tags or [""]},
                        "reason": {"type": "string"},
                    },
                    "required": ["tag", "reason"],
                    "additionalProperties": False,
                },
            }
        },
        "required": ["hints"],
        "additionalProperties": False,
    }


def prompt(text: str, catalog: Catalog, offered: Iterable[str]) -> str:
    chosen = set(offered)
    listed = "\n".join(
        f"- {tag}: {cap.label} ({cap.type.value})"
        for tag, cap in catalog.capabilities.items()
        if tag not in chosen
    )
    already = ", ".join(sorted(chosen)) or "nic"
    return f"Zasoby do wyboru:\n{listed}\nJuż zaoferowane: {already}.\nPlan: {text}"


def _hint(catalog: Catalog, tag: str, reason: str) -> Hint:
    cap = catalog.capabilities[tag]
    return Hint(tag, cap.label, cap.type, cap.conditions, reason.strip()[:REASON_LENGTH])


def _rule_reason(catalog: Catalog, tag: str) -> str:
    return f"Pasuje do Twojego planu: {catalog.capabilities[tag].label.lower()}."


def offer_hints(
    text: str,
    offered: Iterable[str],
    catalog: Catalog,
    preset_id: str | None = None,
    complete: llm.JsonCompleter | None = None,
) -> Hints:
    chosen = set(offered)
    available = {tag: cap for tag, cap in catalog.capabilities.items() if tag not in chosen}

    answer = None
    if complete is not None and available:
        answer = complete(SYSTEM, prompt(text, catalog, chosen), schema(catalog, chosen))
    if answer is not None:
        hints: list[Hint] = []
        for item in answer.get("hints") or ():
            tag, reason = item.get("tag"), item.get("reason")
            fresh = tag in available and tag not in {hint.tag for hint in hints}
            if fresh and isinstance(reason, str) and reason.strip():
                hints.append(_hint(catalog, tag, reason))
        return Hints(tuple(hints[:MAX_HINTS]), "llm")

    tags = list(rules.guess_tags(text, available, rules.OFFER_KEYWORDS))
    for tag in catalog.preset_capabilities.get(preset_id or "", ()):
        if tag in available and tag not in tags:
            tags.append(tag)
    return Hints(tuple(_hint(catalog, tag, _rule_reason(catalog, tag)) for tag in tags[:MAX_HINTS]), "rules")
