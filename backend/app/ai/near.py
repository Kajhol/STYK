"""AI-4: „prawie pasuje” — potrzeby różne od planu tylko podobnym tagiem (FUSION_Concept §4.1, §4.4).

Silnik odrzuca takie potrzeby twardo (``TAG_MISMATCH``) i tak zostaje: to **nie jest** dopasowanie.
Pokazujemy je gospodarzowi osobno, jako „wymaga uzgodnienia”, żeby mógł sam zdecydować, czy
rozszerzyć plan (np. dodać zdolność) albo odpuścić. Nic stąd nie trafia do ``find_matches``,
paczki, alternatyw ani rankingu.

Podobieństwo tagów jest deterministyczne i jawne:
- ``RELATED``: ręcznie opisane pary z powodem (tabela w repo, do przeglądu w PR),
- wspólne słowo w nazwie tagu (``nauka`` ~ ``nauka_razem``).
Bez embeddingów w runtime i bez LLM: ta sama baza daje zawsze ten sam wynik.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime

from app.engine.constraints import ReasonCode, check_need, missing_tags, plan_tags
from app.engine.model import Need, Plan, World

MAX_NEAR = 5

# Pary tagów, które bywają tym samym w praktyce, ale silnik nie może tego założyć sam.
# Klucz bez kolejności; wartość mówi gospodarzowi, co trzeba uzgodnić.
RELATED: dict[frozenset[str], str] = {
    frozenset({"zakupy", "odbior"}): "Odbiór opłaconej rzeczy to nie zakup: ustalcie, kto płaci.",
    frozenset({"zakup", "odbior"}): "Odbiór opłaconej rzeczy to nie zakup: ustalcie, kto płaci.",
    frozenset({"wydruk", "przekazanie"}): "Przekazanie gotowego wydruku wymaga odbioru z ksera.",
    frozenset({"naprawa_odziezy", "szycie_podstawy"}): "Naprawa bez maszyny: ustalcie, czy wystarczy igła.",
    frozenset({"nauka", "nauka_gotowania"}): "Wspólna nauka, ale innego tematu.",
    frozenset({"nauka_gotowania", "gotowanie"}): "Gotowanie bez nauki: ustalcie, czy możesz pokazać.",
    frozenset({"lutowanie", "elektronika"}): "Sprzęt elektroniczny, ale nie wiadomo, czy jest lutownica.",
}
SHARED_WORD = "Podobny zakres: {need_tag} i {plan_tag}."


@dataclass(frozen=True, slots=True)
class NearMiss:
    need: Need
    missing: tuple[str, ...]
    similar_to: tuple[str, ...]
    reasons: tuple[str, ...]


def _words(tag: str) -> set[str]:
    return {word for word in tag.split("_") if len(word) > 2}


def similar(tag: str, offered: Iterable[str]) -> list[tuple[str, str]]:
    """Tagi planu podobne do ``tag`` z powodem, w stałej kolejności (alfabetycznie)."""
    found = []
    for plan_tag in sorted(set(offered)):
        if plan_tag == tag:
            continue
        reason = RELATED.get(frozenset({tag, plan_tag}))
        if reason is None and _words(tag) & _words(plan_tag):
            reason = SHARED_WORD.format(need_tag=tag, plan_tag=plan_tag)
        if reason is not None:
            found.append((plan_tag, reason))
    return found


def near_misses(plan: Plan, needs: Iterable[Need], world: World, now: datetime) -> list[NearMiss]:
    """Potrzeby, którym brakuje wyłącznie tagów, a każdy brakujący ma podobny tag w planie.

    Warunki (wszystkie muszą zachodzić): ten sam tryb, termin nie minął, jedyne naruszenie
    ``check_need`` to ``TAG_MISMATCH``. Kolejność: najbliższy termin, potem stabilne ID.
    """
    offered = plan_tags(plan)
    found = []
    for need in needs:
        if plan.mode not in need.allowed_modes or need.deadline_at <= now:
            continue
        missing = sorted(missing_tags(plan, need, world))
        if not missing:
            continue  # pasuje tagami, więc należy do zwykłych dopasowań albo odrzuceń
        check = check_need(plan, need, world, now)
        if any(violation.code is not ReasonCode.TAG_MISMATCH for violation in check.violations):
            continue
        pairs = {tag: similar(tag, offered) for tag in missing}
        if not all(pairs.values()):
            continue
        similar_to = sorted({plan_tag for found_pairs in pairs.values() for plan_tag, _ in found_pairs})
        reasons = tuple(dict.fromkeys(reason for found_pairs in pairs.values() for _, reason in found_pairs))
        found.append(NearMiss(need, tuple(missing), tuple(similar_to), reasons))
    found.sort(key=lambda item: (item.need.deadline_at, item.need.id))
    return found[:MAX_NEAR]
