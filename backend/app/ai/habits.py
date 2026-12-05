"""Podpowiedzi z nawyków: „znowu wydruk?” (rada mentora, lżejsza wersja odłożonego AI-5).

Bez ML i bez LLM: zwykłe zliczanie **własnej** historii osoby z ostatnich 7 dni. Jeśli ktoś co najmniej
3 razy dodał potrzebę z tym samym rodzajem pomocy albo plan tej samej czynności, Start podsuwa skrót
„jak ostatnio”, który tylko wypełnia formularz polami z ostatniego razu. Nic nie jest wysyłane samo,
nikt inny tego nie widzi i nie ma to wpływu na dopasowania ani ranking (to liczy wyłącznie silnik).
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime, timedelta

from app.engine.model import Need, Plan

WINDOW = timedelta(days=7)
MIN_REPEATS = 3
MAX_HABITS = 2


@dataclass(frozen=True, slots=True)
class Habit:
    kind: str  # "need" albo "plan"
    key: tuple[str, ...]  # posortowane tagi potrzeby albo (action_tag,) planu
    count: int
    last_at: datetime
    need: Need | None = None
    plan: Plan | None = None


def habits(needs: Iterable[tuple[Need, datetime]], plans: Iterable[Plan], now: datetime) -> list[Habit]:
    """Powtarzalne wpisy z okna ``WINDOW`` przed ``now``. Najpierw najczęstsze, potem najświeższe.

    Wzorem („jak ostatnio”) jest najnowszy wpis danej grupy. Potrzeby bez tagów nie tworzą nawyku,
    bo nie wiadomo, co je łączy.
    """
    since = now - WINDOW
    groups: dict[tuple[str, tuple[str, ...]], list[tuple[datetime, Need | Plan]]] = {}
    for need, created_at in needs:
        if need.required_tags and since <= created_at <= now:
            groups.setdefault(("need", tuple(sorted(need.required_tags))), []).append((created_at, need))
    for plan in plans:
        if since <= plan.created_at <= now:
            groups.setdefault(("plan", (plan.action_tag,)), []).append((plan.created_at, plan))

    found = []
    for (kind, key), items in groups.items():
        if len(items) < MIN_REPEATS:
            continue
        last_at, last = max(items, key=lambda item: (item[0], item[1].id))
        found.append(
            Habit(
                kind,
                key,
                len(items),
                last_at,
                need=last if kind == "need" else None,
                plan=last if kind == "plan" else None,
            )
        )
    found.sort(key=lambda habit: (-habit.count, -habit.last_at.timestamp(), habit.kind, habit.key))
    return found[:MAX_HABITS]
