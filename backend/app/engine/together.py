"""Fusion Together: sekwencyjne okna po bazowej czynności gospodarza (§3.2, §4.2, §9B).

Model:
- gospodarz robi swoje (``start_at``–``base_end_at``) w jednym publicznym punkcie,
- kolejne osoby korzystają ze sprzętu/umiejętności **jedna po drugiej** po bazowej czynności,
  nigdy równolegle; okna nie nachodzą na potwierdzone rezerwacje tego planu,
- okno osoby zaczyna się najwcześniej w jej ``earliest_at``; gospodarz czeka, a czekanie się liczy,
- całe okno musi się skończyć przed ``deadline_at`` potrzeby (dostępność potrzebującego).

delta = o ile gospodarz zostaje dłużej (koniec ostatniego okna − koniec bazowej czynności),
pomniejszone o minuty już zarezerwowane w tym planie, bo te ``check_bundle`` dolicza osobno.
Brak sprzętu/umiejętności odrzuca wcześniej ``check_need`` (TAG_MISMATCH).
"""

from __future__ import annotations

from collections.abc import Sequence
from datetime import datetime, timedelta

from app.clock import to_local
from app.engine.constraints import ReasonCode, Violation
from app.engine.model import Mode, Need, Option, Plan, Step, StepKind, World

EXPLANATION = "Kolejne osoby po Twojej czynności, jedna po drugiej, bez równoległego użycia sprzętu."


def _minutes(delta: timedelta) -> int:
    return int(delta.total_seconds() // 60)


def _hhmm(value: datetime) -> str:
    return to_local(value).strftime("%H:%M")


def _name(user_id: str, world: World) -> str:
    return world.users[user_id].display_name if user_id in world.users else user_id


def _sentence(text: str) -> str:
    """„Przerabiam ubrania” → „przerabiam ubrania”, do etykiet typu „Ola: przerabiam ubrania”."""
    return text[:1].lower() + text[1:]


def build_together_option(
    plan: Plan, needs: Sequence[Need], world: World
) -> tuple[Option | None, tuple[Violation, ...]]:
    """Harmonogram okien dla zestawu potrzeb albo przyczyny, dla których się nie da.

    Budżet minut i limity planu sprawdza ``constraints.check_bundle``.
    """
    if plan.mode is not Mode.TOGETHER:
        raise ValueError("build_together_option działa tylko dla planów Together")
    if not needs:
        raise ValueError("Pusty zestaw potrzeb")

    place_id = plan.place_ids[0]
    reserved = sorted(
        (r for r in world.active_reservations(plan_id=plan.id) if r.end_at > plan.base_end_at),
        key=lambda r: r.start_at,
    )
    host = _name(plan.host_id, world)
    steps = [
        Step(StepKind.BASE, place_id, plan.start_at, plan.base_end_at, f"{host}: {_sentence(plan.title)}")
    ]
    violations: list[Violation] = []
    waits: list[tuple[Need, int]] = []

    now = plan.base_end_at
    # Kto może zacząć wcześniej, idzie pierwszy; przy remisie bliższy deadline, potem ID.
    for need in sorted(needs, key=lambda n: (n.earliest_at, n.deadline_at, n.id)):
        start = max(now, need.earliest_at)
        end = start + timedelta(minutes=need.service_minutes)
        for reservation in reserved:  # potwierdzone okna mają pierwszeństwo, przesuwamy się za nie
            if start < reservation.end_at and reservation.start_at < end:
                start = max(start, reservation.end_at)
                end = start + timedelta(minutes=need.service_minutes)
        if end > need.deadline_at:
            violations.append(
                Violation(
                    ReasonCode.TIME_WINDOW,
                    f"{_name(need.requester_id, world)} musiałby skończyć o {_hhmm(end)}, "
                    f"a jest dostępny do {_hhmm(need.deadline_at)}.",
                )
            )
            continue
        if start > now:
            waits.append((need, _minutes(start - now)))
        steps.append(
            Step(
                StepKind.EXTRA,
                place_id,
                start,
                end,
                f"{_name(need.requester_id, world)}: {_sentence(need.title)}",
                (need.id,),
            )
        )
        now = end

    if violations:
        return None, tuple(violations)

    baseline = _minutes(plan.base_end_at - plan.start_at)
    proposed = _minutes(now - plan.start_at)
    already_reserved = sum(r.extra_minutes for r in reserved)
    delta = max(0, proposed - baseline - already_reserved)
    return (
        Option(
            need_ids=tuple(sorted(need.id for need in needs)),
            baseline_minutes=baseline,
            proposed_minutes=proposed,
            delta_minutes=delta,
            start_at=plan.start_at,
            end_at=now,
            steps=tuple(steps),
            explanation=_explain(host, delta, waits, world),
            earliest_deadline_at=min(need.deadline_at for need in needs),
        ),
        (),
    )


def _explain(host: str, delta: int, waits: list[tuple[Need, int]], world: World) -> str:
    if not waits:
        return EXPLANATION
    details = "; ".join(
        f"{_name(need.requester_id, world)} jest dostępny od {_hhmm(need.earliest_at)}, "
        f"więc {host} czeka {minutes} min"
        for need, minutes in waits
    )
    return f"{EXPLANATION} {details}: razem +{delta} min (szacunek)."
