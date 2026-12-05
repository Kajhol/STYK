"""Od wybranej paczki do potwierdzonej rezerwacji (§6, §7 on_accept): czyste funkcje.

- ``split_delta``: dzieli deltę paczki na przypisania tak, żeby suma była dokładnie deltą paczki
  (koszt krańcowy w kolejności z harmonogramu). Dzięki temu budżet całego planu liczony
  z rezerwacji zgadza się z tym, co gospodarz zobaczył przy wyborze.
- ``need_window``: okno potrzeby w harmonogramie paczki (od obsługi do przekazania).
- ``revalidate``: ponowna walidacja jednego przypisania tuż przed rezerwacją, na aktualnych
  rezerwacjach i czasie serwera. Pierwsze naruszenie albo ``None``.

Transakcje, wersje i zapis należą do warstwy API/db; tu tylko decyzja.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from datetime import datetime

from app.engine.constraints import (
    ReasonCode,
    Violation,
    check_bundle,
    check_need,
    conflicts_with_reservations,
)
from app.engine.model import Mode, Need, Option, Plan, World

Builder = Callable[[Plan, Sequence[Need], World], tuple[Option | None, tuple[Violation, ...]]]


def need_window(option: Option, need_id: str) -> tuple[datetime, datetime]:
    """Od początku pierwszego do końca ostatniego kroku, który dotyczy tej potrzeby."""
    steps = [step for step in option.steps if need_id in step.need_ids]
    if not steps:
        raise ValueError(f"Potrzeby {need_id!r} nie ma w harmonogramie")
    return min(step.start_at for step in steps), max(step.end_at for step in steps)


def split_delta(
    plan: Plan, needs: Sequence[Need], world: World, option: Option, builder: Builder
) -> dict[str, int]:
    """Minuty przypisane każdej potrzebie; suma = ``option.delta_minutes``.

    Kolejność jak w harmonogramie (kto wcześniej, ten pierwszy), potem ID. Każda kolejna potrzeba
    dostaje tyle, o ile rośnie delta po jej dołożeniu. Ostatnia wyrównuje resztę, więc suma
    zawsze się zgadza, nawet gdy wspólny punkt trasy obniża koszt kolejnych osób.
    """
    by_id = {need.id: need for need in needs}
    order = sorted(option.need_ids, key=lambda need_id: (need_window(option, need_id)[0], need_id))
    shares: dict[str, int] = {}
    previous = 0
    for index, need_id in enumerate(order):
        if index == len(order) - 1:
            shares[need_id] = max(0, option.delta_minutes - sum(shares.values()))
            break
        prefix, _ = builder(plan, [by_id[n] for n in order[: index + 1]], world)
        delta = prefix.delta_minutes if prefix is not None else previous
        shares[need_id] = max(0, delta - previous)
        previous = max(previous, delta)
    if sum(shares.values()) != option.delta_minutes:  # np. gdy prefiks był droższy niż całość
        overflow = sum(shares.values()) - option.delta_minutes
        for need_id in reversed(order):
            cut = min(overflow, shares[need_id])
            shares[need_id] -= cut
            overflow -= cut
    return shares


def revalidate(
    plan: Plan,
    need: Need,
    world: World,
    now: datetime,
    *,
    start_at: datetime,
    end_at: datetime,
    extra_minutes: int,
) -> Violation | None:
    """Czy to przypisanie nadal da się zarezerwować (TTL, rezerwacje, budżet całego planu, termin)."""
    check = check_need(plan, need, world, now)
    blocking = [v for v in check.violations if v.code is not ReasonCode.OVER_BUDGET]
    if blocking:
        return blocking[0]
    if end_at > need.deadline_at or now >= need.deadline_at:
        return Violation(ReasonCode.TIME_WINDOW, "Termin tej potrzeby już nie pozwala na wykonanie.")
    if plan.mode is Mode.TOGETHER and conflicts_with_reservations(plan, start_at, end_at, world):
        return Violation(ReasonCode.TIME_WINDOW, "To okno zajęła w międzyczasie inna potwierdzona osoba.")
    bundle = check_bundle(plan, [need], world, extra_minutes=extra_minutes)
    return bundle[0] if bundle else None
