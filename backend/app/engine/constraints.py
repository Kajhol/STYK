"""Twarde ograniczenia §4.4 z kodami przyczyn (FUSION_Concept §4.4, kontrakt ``rejected[].code``).

Dwa poziomy sprawdzania:

- ``check_need`` — czy pojedyncza potrzeba w ogóle może trafić do planu (filtr kandydatów, §7).
  Zwraca wszystkie naruszenia w stałej kolejności; pierwsze jest główną przyczyną dla UI.
- ``check_bundle`` — czy wybrana paczka potrzeb mieści się w limitach całego planu
  (budżet minut, koszt, liczba próśb, ilość zasobu). Deltę liczą moduły Along/Together.

Kody ``SAME_USER`` i ``NOT_VISIBLE`` są ukryte (``HIDDEN_CODES``): to nie są odrzucenia,
które pokazujemy gospodarzowi, tylko rekordy, które w ogóle nie są kandydatami.
``BLOCKED`` ma neutralny opis i nie zdradza, kto kogo zablokował.

Czas zawsze przychodzi jako argument ``now`` (z ``clock.now()`` w warstwie api), nigdy z zegara systemu.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum

from app.clock import to_local
from app.engine.model import CapabilityType, Mode, Need, NeedStatus, Plan, PlanStatus, World


class ReasonCode(StrEnum):
    # Kolejność deklaracji = priorytet przyczyny głównej.
    SAME_USER = "SAME_USER"
    NOT_VISIBLE = "NOT_VISIBLE"
    BLOCKED = "BLOCKED"
    PLAN_EXPIRED = "PLAN_EXPIRED"
    NEED_RESERVED = "NEED_RESERVED"
    MODE_MISMATCH = "MODE_MISMATCH"
    TAG_MISMATCH = "TAG_MISMATCH"
    PLACE_NOT_ALLOWED = "PLACE_NOT_ALLOWED"
    CAPACITY = "CAPACITY"
    OVER_COST = "OVER_COST"
    TIME_WINDOW = "TIME_WINDOW"
    OVER_BUDGET = "OVER_BUDGET"


HIDDEN_CODES = frozenset({ReasonCode.SAME_USER, ReasonCode.NOT_VISIBLE})
_PRIORITY = {code: index for index, code in enumerate(ReasonCode)}


@dataclass(frozen=True, slots=True)
class Violation:
    code: ReasonCode
    reason: str

    @property
    def hidden(self) -> bool:
        return self.code in HIDDEN_CODES


@dataclass(frozen=True, slots=True)
class NeedCheck:
    need_id: str
    violations: tuple[Violation, ...]

    @property
    def ok(self) -> bool:
        return not self.violations

    @property
    def primary(self) -> Violation | None:
        return self.violations[0] if self.violations else None

    @property
    def hidden(self) -> bool:
        """Rekord, którego gospodarz nie widzi nawet jako odrzucenia (własny, spoza społeczności)."""
        return any(violation.hidden for violation in self.violations)


def _sorted(violations: Iterable[Violation]) -> tuple[Violation, ...]:
    return tuple(sorted(violations, key=lambda violation: _PRIORITY[violation.code]))


def _hhmm(value: datetime) -> str:
    """Godzina w strefie wyświetlania (Europe/Warsaw), bo opis trafia do UI."""
    return to_local(value).strftime("%H:%M")


def plan_tags(plan: Plan) -> frozenset[str]:
    return frozenset(cap.tag for cap in plan.capabilities if cap.quantity > 0) | {plan.action_tag}


def missing_tags(plan: Plan, need: Need, world: World) -> frozenset[str]:
    """Tagi rezultatu potrzeby, których plan nie spełnia (§3.2: rezultat → sprzęt/umiejętność)."""
    offered = plan_tags(plan)
    missing = set()
    for tag in need.required_tags:
        if tag in offered:
            continue
        required = world.tag_requirements.get(tag)
        if not required or not required <= offered:
            missing.add(tag)
    return frozenset(missing)


def capabilities_used(plan: Plan, need: Need, world: World) -> frozenset[str]:
    """Zdolności planu, które zużywa potrzeba (do liczenia ilości w paczce)."""
    used = set()
    for tag in need.required_tags:
        if plan.capability(tag) is not None:
            used.add(tag)
        else:
            required = world.tag_requirements.get(tag, frozenset())
            used.update(cap for cap in required if plan.capability(cap) is not None)
    return frozenset(used)


def window_end(plan: Plan, budget_minutes: int | None = None) -> datetime:
    """Koniec planu z budżetem dodatkowych minut (``budget_minutes`` = podgląd suwaka)."""
    budget = plan.extra_budget_minutes if budget_minutes is None else budget_minutes
    return plan.base_end_at + timedelta(minutes=budget)


def service_interval(plan: Plan, need: Need, budget_minutes: int | None = None) -> tuple[datetime, datetime]:
    """Najszersze okno, w którym obsługa potrzeby może się odbyć w granicach planu.

    Along: w trakcie trasy (od startu do końca z budżetem). Together: w dodatkowym oknie
    po bazowej czynności, bo sprzęt jest używany sekwencyjnie (§4.2).
    """
    earliest_plan = plan.base_end_at if plan.mode is Mode.TOGETHER else plan.start_at
    return max(earliest_plan, need.earliest_at), min(window_end(plan, budget_minutes), need.deadline_at)


def overlaps(a_start: datetime, a_end: datetime, b_start: datetime, b_end: datetime) -> bool:
    return a_start < b_end and b_start < a_end


def check_need(
    plan: Plan, need: Need, world: World, now: datetime, *, budget_minutes: int | None = None
) -> NeedCheck:
    """§4.4 pkt 1–6 dla pary plan–potrzeba. Brak naruszeń = kandydat dla Along/Together.

    ``budget_minutes`` nadpisuje budżet planu na potrzeby podglądu suwaka (bez zapisu).
    """
    budget = plan.extra_budget_minutes if budget_minutes is None else budget_minutes
    violations: list[Violation] = []
    add = violations.append

    # 1. Ta sama społeczność, różne osoby, aktywne rekordy, brak blokady.
    if plan.host_id == need.requester_id:
        add(Violation(ReasonCode.SAME_USER, "To Twoja własna potrzeba."))
    host, requester = world.users.get(plan.host_id), world.users.get(need.requester_id)
    if (
        plan.community_id != need.community_id
        or host is None
        or requester is None
        or not host.active
        or not requester.active
        or host.community_id != plan.community_id
        or requester.community_id != need.community_id
        or need.status in (NeedStatus.CANCELLED, NeedStatus.EXPIRED, NeedStatus.COMPLETED)
    ):
        add(Violation(ReasonCode.NOT_VISIBLE, "Niedostępne."))
    if world.is_blocked(plan.host_id, need.requester_id):
        add(Violation(ReasonCode.BLOCKED, "Niedostępne."))

    # 5. Plan nie wygasł, potrzeba nie jest już zarezerwowana.
    if plan.status is not PlanStatus.OPEN or now >= plan.accept_until:
        add(Violation(ReasonCode.PLAN_EXPIRED, "Czas na dołączenie do tego planu minął."))
    if need.status is NeedStatus.RESERVED or world.active_reservations(need_id=need.id):
        add(Violation(ReasonCode.NEED_RESERVED, "Ta potrzeba ma już potwierdzoną pomoc."))

    # 1. Zgodny tryb i tagi; 2. wymagany sprzęt/umiejętności.
    if plan.mode not in need.allowed_modes:
        add(Violation(ReasonCode.MODE_MISMATCH, "Potrzeba nie pasuje do trybu tego planu."))
    missing = missing_tags(plan, need, world)
    if missing:
        add(Violation(ReasonCode.TAG_MISMATCH, "Plan nie obejmuje: " + ", ".join(sorted(missing)) + "."))

    # 2. i 6. Zgodne miejsce: tylko publiczne punkty planu albo jawnie dopuszczone odbicia.
    place_violation = _check_place(plan, need, world)
    if place_violation:
        add(place_violation)

    # 2. Ilość / capacity.
    if plan.max_requests < 1:
        add(Violation(ReasonCode.CAPACITY, "Plan nie przyjmuje już kolejnych próśb."))
    for tag in sorted(capabilities_used(plan, need, world)):
        capability = plan.capability(tag)
        if capability is not None and need.quantity > capability.quantity:
            add(Violation(ReasonCode.CAPACITY, f"Za duża ilość dla: {capability.label or tag}."))
            break

    # 4. Koszt: każdy zakup <= limit potrzebującego, łącznie <= limit gospodarza.
    if need.estimated_cost_grosz > need.max_cost_grosz or need.estimated_cost_grosz > plan.max_cost_grosz:
        add(Violation(ReasonCode.OVER_COST, "Szacowany koszt przekracza ustalony limit."))

    # 3. Termin mieści się w oknie potrzeby i granicach planu; brak kolizji z potwierdzonymi.
    time_violation = _check_time(plan, need, now, budget)
    if time_violation:
        add(time_violation)

    # 4. Sama obsługa nie może przekraczać budżetu dodatkowych minut.
    if need.service_minutes > budget:
        add(
            Violation(
                ReasonCode.OVER_BUDGET,
                f"Obsługa zajmuje {need.service_minutes} min, a limit to {budget} min.",
            )
        )

    return NeedCheck(need.id, _sorted(violations))


def _check_place(plan: Plan, need: Need, world: World) -> Violation | None:
    places = [need.service_place_id] + ([need.handover_place_id] if need.handover_place_id else [])
    for place_id in places:
        place = world.places.get(place_id)
        if place is None or not place.public_zone or place.community_id != plan.community_id:
            return Violation(ReasonCode.PLACE_NOT_ALLOWED, "To miejsce nie jest publicznym punktem kampusu.")
        if place_id not in plan.allowed_place_ids:
            return Violation(
                ReasonCode.PLACE_NOT_ALLOWED,
                f"{place.label} jest poza Twoją trasą i nie został dopuszczony jako dodatkowy przystanek.",
            )
    return None


def _check_time(plan: Plan, need: Need, now: datetime, budget: int) -> Violation | None:
    if now >= need.deadline_at:
        return Violation(ReasonCode.TIME_WINDOW, "Termin tej potrzeby już minął.")
    start, end = service_interval(plan, need, budget)
    if start + timedelta(minutes=need.service_minutes) > end:
        plan_end = window_end(plan, budget)
        if need.deadline_at <= start and need.deadline_at < plan_end:
            return Violation(
                ReasonCode.TIME_WINDOW,
                f"Termin potrzeby ({_hhmm(need.deadline_at)}) mija przed możliwą obsługą ({_hhmm(start)}).",
            )
        if need.earliest_at >= plan_end:
            return Violation(
                ReasonCode.TIME_WINDOW,
                f"Dostępność od {_hhmm(need.earliest_at)}, a okno kończy się o {_hhmm(plan_end)}: "
                "nie da się wykonać czynności.",
            )
        return Violation(
            ReasonCode.TIME_WINDOW,
            f"Dostępne od {_hhmm(start)} do {_hhmm(end)}: za mało czasu na {need.service_minutes} min.",
        )
    return None


def conflicts_with_reservations(
    plan: Plan, start_at: datetime, end_at: datetime, world: World, *, ignore_need_id: str | None = None
) -> bool:
    """Czy proponowane okno koliduje z potwierdzonym zobowiązaniem w tym planie (§4.4 pkt 3).

    Dla Together sprzęt jest używany sekwencyjnie, więc każde nakładanie się okien to kolizja.
    """
    return any(
        overlaps(start_at, end_at, reservation.start_at, reservation.end_at)
        for reservation in world.active_reservations(plan_id=plan.id)
        if reservation.need_id != ignore_need_id and reservation.start_at < reservation.end_at
    )


def check_bundle(
    plan: Plan, needs: Sequence[Need], world: World, *, extra_minutes: int, budget_minutes: int | None = None
) -> tuple[Violation, ...]:
    """Limity całego planu dla paczki (§4.4 pkt 2 i 4, §6: budżet liczony dla całego planu).

    ``extra_minutes`` to delta paczki policzona przez Along/Together. Wcześniej potwierdzone
    rezerwacje planu zużywają ten sam budżet, koszt i liczbę miejsc.
    ``budget_minutes`` pozwala policzyć podgląd suwaka bez zmiany planu.
    """
    if len({need.id for need in needs}) != len(needs):
        raise ValueError("Paczka zawiera tę samą potrzebę dwa razy")
    budget = plan.extra_budget_minutes if budget_minutes is None else budget_minutes
    reserved = world.active_reservations(plan_id=plan.id)
    violations: list[Violation] = []

    used_minutes = extra_minutes + sum(reservation.extra_minutes for reservation in reserved)
    if used_minutes > budget:
        violations.append(
            Violation(ReasonCode.OVER_BUDGET, f"Razem +{used_minutes} min, a limit to {budget} min.")
        )

    total_cost = sum(need.estimated_cost_grosz for need in needs) + sum(r.cost_grosz for r in reserved)
    if total_cost > plan.max_cost_grosz:
        violations.append(Violation(ReasonCode.OVER_COST, "Łączny koszt przekracza limit gospodarza."))

    if len(needs) + len(reserved) > plan.max_requests:
        violations.append(
            Violation(ReasonCode.CAPACITY, f"Plan przyjmuje najwyżej {plan.max_requests} prośby.")
        )
    else:
        usage: dict[str, int] = {}
        for need in needs:
            for tag in capabilities_used(plan, need, world):
                usage[tag] = usage.get(tag, 0) + need.quantity
        for tag, used in sorted(usage.items()):
            capability = plan.capability(tag)
            # Przedmiot (ITEM) używany sekwencyjnie nie zużywa się, liczymy tylko równoległe zadania.
            is_task = capability is not None and capability.type is CapabilityType.TASK
            if is_task and used > capability.quantity:
                violations.append(
                    Violation(ReasonCode.CAPACITY, f"Za mało miejsca na: {capability.label or tag}.")
                )
                break

    return _sorted(violations)
