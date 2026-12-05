"""Fusion Along: wstawianie odbiorów i przekazań w trasę, którą gospodarz i tak idzie (§3.1, §4.2).

Model trasy:
- trasa bazowa to punkty planu w kolejności; między punktami idziemy najkrótszą ścieżką z grafu,
- odbiór potrzeby dzieje się w ``service_place_id``, przekazanie w ``handover_place_id`` (zawsze później),
- punkt, który już jest na trasie, wykorzystujemy (wspólny punkt liczony raz),
- punkt spoza trasy (tylko jawnie dopuszczony) wstawiamy tam, gdzie najmniej wydłuża drogę.

Czas: ``service_minutes`` obejmuje obsługę i przekazanie tej potrzeby (§9A: „2 min obsługi
i przekazania”), więc samo przekazanie ma zerowy czas. Jeśli gospodarz dotrze przed
``earliest_at``, czeka, a czekanie wlicza się w deltę.

delta = czas trasy z fuzją − czas trasy bazowej (≥ 0). Wszystko to szacunek, nie pomiar.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from app.clock import to_local
from app.engine.constraints import ReasonCode, Violation
from app.engine.graph import CampusGraph
from app.engine.model import Mode, Need, Option, Plan, Step, StepKind, World


@dataclass(slots=True)
class _Visit:
    place_id: str
    base_service_minutes: int = 0
    is_base: bool = True
    services: list[Need] = field(default_factory=list)
    handovers: list[Need] = field(default_factory=list)


def _minutes(delta: timedelta) -> int:
    return int(delta.total_seconds() // 60)


def _hhmm(value: datetime) -> str:
    return to_local(value).strftime("%H:%M")


def _names(needs: Sequence[Need], world: World) -> str:
    return ", ".join(
        world.users[need.requester_id].display_name if need.requester_id in world.users else need.requester_id
        for need in needs
    )


def baseline_minutes(plan: Plan, graph: CampusGraph) -> int | None:
    """Czas trasy bazowej: przejścia między punktami + czynności gospodarza w punktach."""
    route = graph.route_minutes(plan.place_ids)
    if route is None:
        return None
    return route + sum(stop.base_service_minutes for stop in plan.stops)


def _insertion_cost(graph: CampusGraph, route: list[_Visit], index: int, place_id: str) -> int | None:
    previous = route[index - 1].place_id
    following = route[index].place_id if index < len(route) else None
    to_new = graph.minutes(previous, place_id)
    if to_new is None:
        return None
    if following is None:
        return to_new
    from_new = graph.minutes(place_id, following)
    direct = graph.minutes(previous, following)
    if from_new is None or direct is None:
        return None
    return to_new + from_new - direct


def _visit_index(graph: CampusGraph, route: list[_Visit], place_id: str, after: int) -> int | None:
    """Indeks wizyty w ``place_id`` nie wcześniej niż ``after``; jeśli brak, wstawia najtańszą wizytę."""
    for index in range(after, len(route)):
        if route[index].place_id == place_id:
            return index
    best: tuple[int, int] | None = None
    # Nie wstawiamy przed punkt startu (gospodarz zaczyna tam, gdzie zadeklarował)
    # ani przed wizytę ``after`` (przekazanie zawsze po odbiorze).
    for index in range(after + 1, len(route) + 1):
        cost = _insertion_cost(graph, route, index, place_id)
        if cost is not None and (best is None or cost < best[0]):
            best = (cost, index)
    if best is None:
        return None
    route.insert(best[1], _Visit(place_id, is_base=False))
    return best[1]


def build_along_option(
    plan: Plan, needs: Sequence[Need], world: World, graph: CampusGraph
) -> tuple[Option | None, tuple[Violation, ...]]:
    """Trasa i harmonogram dla zestawu potrzeb. Zwraca opcję albo przyczyny, dla których się nie da.

    Nie sprawdza budżetu ani limitów planu (to robi ``constraints.check_bundle``),
    tylko wykonalność trasy i terminów każdej potrzeby.
    """
    if plan.mode is not Mode.ALONG:
        raise ValueError("build_along_option działa tylko dla planów Along")
    if not needs:
        raise ValueError("Pusty zestaw potrzeb")
    ordered = sorted(needs, key=lambda need: need.id)

    baseline = baseline_minutes(plan, graph)
    if baseline is None:
        return None, (Violation(ReasonCode.PLACE_NOT_ALLOWED, "Trasa planu nie jest połączona w schemacie."),)

    route = [_Visit(stop.place_id, stop.base_service_minutes) for stop in plan.stops]
    for need in ordered:
        service_index = _visit_index(graph, route, need.service_place_id, 0)
        if service_index is None:
            return None, (_unreachable(need, need.service_place_id, world),)
        route[service_index].services.append(need)
        if need.handover_place_id is None:
            continue
        handover_index = _visit_index(graph, route, need.handover_place_id, service_index)
        if handover_index is None:
            return None, (_unreachable(need, need.handover_place_id, world),)
        route[handover_index].handovers.append(need)

    steps, finished_at, violations = _schedule(plan, route, world, graph)
    if violations:
        return None, violations

    proposed = _minutes(finished_at - plan.start_at)
    delta = proposed - baseline
    detours = [visit.place_id for visit in route if not visit.is_base]
    return (
        Option(
            need_ids=tuple(need.id for need in ordered),
            baseline_minutes=baseline,
            proposed_minutes=proposed,
            delta_minutes=delta,
            start_at=plan.start_at,
            end_at=finished_at,
            steps=steps,
            explanation=_explain(delta, detours, world),
            earliest_deadline_at=min(need.deadline_at for need in ordered),
        ),
        (),
    )


def _schedule(
    plan: Plan, route: list[_Visit], world: World, graph: CampusGraph
) -> tuple[tuple[Step, ...], datetime, tuple[Violation, ...]]:
    steps: list[Step] = []
    violations: list[Violation] = []
    now = plan.start_at
    for index, visit in enumerate(route):
        if index:
            travel = graph.minutes(route[index - 1].place_id, visit.place_id)
            assert travel is not None  # trasa zbudowana tylko z osiągalnych punktów
            now += timedelta(minutes=travel)
        arrived = now
        now += timedelta(minutes=visit.base_service_minutes)

        if visit.services:
            service_start = None
            for need in sorted(visit.services, key=lambda n: n.id):
                start = max(now, need.earliest_at)  # przed earliest_at gospodarz czeka
                service_start = service_start or start
                now = start + timedelta(minutes=need.service_minutes)
                if need.handover_place_id is None and now > need.deadline_at:
                    violations.append(_late(need, now))
            steps.append(
                Step(
                    StepKind.EXTRA,
                    visit.place_id,
                    service_start,
                    now,
                    f"Odbiór dla: {_names(visit.services, world)}",
                    tuple(n.id for n in visit.services),
                )
            )
        if visit.handovers:
            for need in visit.handovers:
                if now > need.deadline_at:
                    violations.append(_late(need, now))
            steps.append(
                Step(
                    StepKind.EXTRA,
                    visit.place_id,
                    now,
                    now,
                    f"Przekazanie: {_names(visit.handovers, world)}",
                    tuple(n.id for n in visit.handovers),
                )
            )
        if not visit.services and not visit.handovers:
            steps.append(
                Step(StepKind.BASE, visit.place_id, arrived, now, "Start" if index == 0 else "Przejście")
            )
    return tuple(steps), now, tuple(violations)


def _late(need: Need, at: datetime) -> Violation:
    return Violation(
        ReasonCode.TIME_WINDOW,
        f"Przekazanie byłoby o {_hhmm(at)}, a termin mija o {_hhmm(need.deadline_at)}.",
    )


def _unreachable(need: Need, place_id: str, world: World) -> Violation:
    label = world.places[place_id].label if place_id in world.places else place_id
    return Violation(ReasonCode.PLACE_NOT_ALLOWED, f"{label}: brak przejścia w schemacie kampusu.")


def _explain(delta: int, detours: list[str], world: World) -> str:
    if not detours:
        return (
            f"Wszystkie punkty są już na Twojej trasie; dodatkowe +{delta} min (szacunek) "
            "to obsługa i przekazania."
        )
    labels = ", ".join(world.places[p].label if p in world.places else p for p in detours)
    return (
        f"Dodatkowy przystanek: {labels}. Razem +{delta} min (szacunek) z dojściem, obsługą i przekazaniem."
    )
