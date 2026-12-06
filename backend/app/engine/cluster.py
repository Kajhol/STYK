"""Clustering: najlepsza paczka potrzeb dla planu + opcje indywidualne + odrzucone (§4.3, §7).

1. Filtr: ``check_need`` (twarde ograniczenia §4.4). Ukryte rekordy (własne, spoza społeczności)
   znikają bez śladu; pozostałe niezgodne trafiają do ``rejected`` z kodem i powodem.
2. Pula: do 8 kandydatów, deterministycznie (najbliższy deadline, potem ID).
3. Każdy niepusty podzbiór (≤ 255): harmonogram trybu (Along/Together) + limity całego planu.
4. Ranking wykonalnych paczek: więcej różnych potrzeb → niższa delta → najbliższy deadline → stabilne ID.

``searched`` mówi uczciwie, ile przeszukano: nie twierdzimy, że to globalne optimum.
``budget_minutes`` liczy podgląd suwaka bez zmiany planu.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import datetime
from itertools import combinations

from app.engine.along import build_along_option
from app.engine.constraints import ReasonCode, Violation, check_bundle, check_need
from app.engine.graph import CampusGraph
from app.engine.model import Mode, Need, Option, Plan, World
from app.engine.together import build_together_option

MAX_CANDIDATES = 8

Builder = Callable[[Plan, Sequence[Need], World], tuple[Option | None, tuple[Violation, ...]]]


@dataclass(frozen=True, slots=True)
class Rejection:
    need: Need
    violation: Violation


@dataclass(frozen=True, slots=True)
class Searched:
    candidates: int
    subsets: int
    not_searched_need_ids: tuple[str, ...] = ()


@dataclass(frozen=True, slots=True)
class MatchResult:
    plan_id: str
    mode: Mode
    extra_budget_minutes: int
    best: Option | None
    alternatives: tuple[Option, ...]
    rejected: tuple[Rejection, ...]
    searched: Searched


@dataclass(frozen=True, slots=True)
class Evaluation:
    """Wynik dla zestawu wybranego przez gospodarza: opcja (jeśli trasa wykonalna) i naruszenia limitów."""

    option: Option | None
    violations: tuple[Violation, ...]

    @property
    def ok(self) -> bool:
        return self.option is not None and not self.violations


def builder_for(plan: Plan, graph: CampusGraph) -> Builder:
    if plan.mode is Mode.ALONG:
        return lambda p, needs, w: build_along_option(p, needs, w, graph)
    return build_together_option


def rank_key(option: Option) -> tuple:
    """Więcej potrzeb → niższa delta → najbliższy deadline → stabilne ID (§4.3)."""
    return (-len(option.need_ids), option.delta_minutes, option.earliest_deadline_at, option.need_ids)


def evaluate(
    plan: Plan,
    needs: Sequence[Need],
    world: World,
    builder: Builder,
    *,
    budget_minutes: int | None = None,
) -> Evaluation:
    """Harmonogram + limity planu dla konkretnego zestawu (np. ręczny wybór gospodarza)."""
    option, violations = builder(plan, needs, world)
    if option is None:
        return Evaluation(None, violations)
    limits = check_bundle(
        plan, needs, world, extra_minutes=option.delta_minutes, budget_minutes=budget_minutes
    )
    return Evaluation(option, limits)


def join_option(
    plan: Plan, need: Need, world: World, now: datetime, builder: Builder
) -> tuple[Option | None, Violation | None]:
    """Czy ta jedna potrzeba zmieści się teraz w planie (prośba o dołączenie z okienka).

    Te same twarde ograniczenia co przy wyborze gospodarza (§4.4), liczone na aktualnych
    rezerwacjach planu: Together ustawia okno za już potwierdzonymi osobami, a ``check_bundle``
    dolicza zajęty budżet, koszt i miejsca. Zwraca opcję albo pierwsze naruszenie.
    """
    check = check_need(plan, need, world, now)
    if not check.ok:
        return None, check.primary
    result = evaluate(plan, [need], world, builder)
    if result.option is None:
        return None, result.violations[0] if result.violations else None
    if result.violations:
        return result.option, result.violations[0]
    return result.option, None


def find_matches(
    plan: Plan,
    needs: Sequence[Need],
    world: World,
    now: datetime,
    builder: Builder,
    *,
    budget_minutes: int | None = None,
) -> MatchResult:
    budget = plan.extra_budget_minutes if budget_minutes is None else budget_minutes

    candidates: list[Need] = []
    rejected: dict[str, Rejection] = {}
    for need in sorted(needs, key=lambda n: n.id):
        check = check_need(plan, need, world, now, budget_minutes=budget)
        if check.hidden:
            continue
        if check.ok:
            candidates.append(need)
        else:
            rejected[need.id] = Rejection(need, check.primary)

    candidates.sort(key=lambda n: (n.deadline_at, n.id))
    pool, overflow = candidates[:MAX_CANDIDATES], candidates[MAX_CANDIDATES:]

    feasible: list[Option] = []
    singles: dict[str, Option] = {}
    single_failures: dict[str, Violation] = {}
    subsets = 0
    for size in range(1, len(pool) + 1):
        for subset in combinations(pool, size):
            subsets += 1
            result = evaluate(plan, subset, world, builder, budget_minutes=budget)
            if result.ok:
                feasible.append(result.option)
                if size == 1:
                    singles[subset[0].id] = result.option
            elif size == 1 and result.violations:
                single_failures[subset[0].id] = result.violations[0]

    # Potrzeba, której nie da się obsłużyć nawet osobno, jest odrzucona z konkretnym powodem.
    for need in pool:
        if need.id not in singles and need.id in single_failures:
            rejected[need.id] = Rejection(need, single_failures[need.id])

    alternatives = tuple(
        sorted(singles.values(), key=lambda o: (o.delta_minutes, o.earliest_deadline_at, o.need_ids))
    )
    best = min(feasible, key=rank_key) if feasible else None

    # Wykonalna osobno, ale poza najlepszą paczką: mówimy wprost, czemu nie weszła (efekt suwaka).
    left_out = []
    if best is not None:
        by_id = {need.id: need for need in pool}
        best_needs = [by_id[need_id] for need_id in best.need_ids]
        for need_id in sorted(set(singles) - set(best.need_ids)):
            need = by_id[need_id]
            together = evaluate(plan, [*best_needs, need], world, builder, budget_minutes=budget)
            if together.violations:
                left_out.append(Rejection(need, _left_out_reason(together, budget)))

    return MatchResult(
        plan_id=plan.id,
        mode=plan.mode,
        extra_budget_minutes=budget,
        best=best,
        alternatives=alternatives,
        rejected=(*left_out, *(rejected[need_id] for need_id in sorted(rejected))),
        searched=Searched(len(pool), subsets, tuple(n.id for n in overflow)),
    )


def _left_out_reason(evaluation: Evaluation, budget: int) -> Violation:
    violation = evaluation.violations[0]
    if violation.code is ReasonCode.OVER_BUDGET and evaluation.option is not None:
        return Violation(
            ReasonCode.OVER_BUDGET,
            f"Razem z najlepszą paczką byłoby +{evaluation.option.delta_minutes} min, "
            f"a limit to {budget} min. Możesz wybrać tę potrzebę osobno.",
        )
    return Violation(violation.code, f"Nie mieści się w paczce razem z pozostałymi: {violation.reason}")
