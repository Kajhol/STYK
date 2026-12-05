"""Typy domenowe silnika (FUSION_Concept §6, kontrakt ``contract/api.md``).

Wszystkie typy są niezmienne (``frozen``), żeby silnik był czystą funkcją stanu.
Warstwa db buduje je z wierszy bazy; silnik nigdy nie czyta bazy sam.

Zasady danych (§6): czas zawsze z offsetem (UTC lub strefa), pieniądze w całkowitych groszach,
minuty nieujemne. Błędne dane zgłaszamy od razu (``ValueError``), zamiast liczyć na nich dopasowania.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta
from enum import StrEnum


class Mode(StrEnum):
    ALONG = "ALONG"
    TOGETHER = "TOGETHER"


class CapabilityType(StrEnum):
    TASK = "TASK"
    ITEM = "ITEM"
    SKILL = "SKILL"


class PlanStatus(StrEnum):
    OPEN = "OPEN"
    CLOSED_TO_JOIN = "CLOSED_TO_JOIN"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class NeedStatus(StrEnum):
    OPEN = "OPEN"
    RESERVED = "RESERVED"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"
    EXPIRED = "EXPIRED"


class ReservationStatus(StrEnum):
    ACTIVE = "ACTIVE"
    RELEASED = "RELEASED"


def _require_aware(name: str, value: datetime) -> None:
    if value.tzinfo is None:
        raise ValueError(f"{name}: datetime bez strefy, użyj clock.parse_iso() albo clock.now()")


def _require_non_negative(name: str, value: int) -> None:
    if value < 0:
        raise ValueError(f"{name}: wartość nie może być ujemna ({value})")


@dataclass(frozen=True, slots=True)
class User:
    id: str
    display_name: str
    community_id: str
    active: bool = True


@dataclass(frozen=True, slots=True)
class Place:
    """Publiczny punkt kampusu. Prywatnych miejsc (pokoje) nie modelujemy wcale (§8)."""

    id: str
    community_id: str
    label: str
    public_zone: bool = True
    x: float | None = None
    y: float | None = None


@dataclass(frozen=True, slots=True)
class Edge:
    """Krawędź schematycznego grafu kampusu; czas pieszo w minutach (szacunek, nie pomiar)."""

    from_place_id: str
    to_place_id: str
    travel_minutes: int
    active: bool = True

    def __post_init__(self) -> None:
        _require_non_negative("Edge.travel_minutes", self.travel_minutes)
        if self.from_place_id == self.to_place_id:
            raise ValueError(f"Edge: pętla w punkcie {self.from_place_id!r}")


@dataclass(frozen=True, slots=True)
class PlanStop:
    """Punkt trasy bazowej planu Along (dla Together jeden punkt)."""

    place_id: str
    order_index: int
    base_service_minutes: int = 0

    def __post_init__(self) -> None:
        _require_non_negative("PlanStop.order_index", self.order_index)
        _require_non_negative("PlanStop.base_service_minutes", self.base_service_minutes)


@dataclass(frozen=True, slots=True)
class Capability:
    """Co gospodarz udostępnia w ramach planu: czynność, przedmiot albo umiejętność."""

    tag: str
    type: CapabilityType
    quantity: int = 1
    label: str = ""
    conditions: str = ""

    def __post_init__(self) -> None:
        _require_non_negative("Capability.quantity", self.quantity)
        object.__setattr__(self, "type", CapabilityType(self.type))


@dataclass(frozen=True, slots=True)
class Plan:
    id: str
    host_id: str
    community_id: str
    mode: Mode
    action_tag: str
    title: str
    created_at: datetime
    start_at: datetime
    base_end_at: datetime
    accept_until: datetime
    extra_budget_minutes: int
    max_requests: int
    max_cost_grosz: int
    stops: tuple[PlanStop, ...]
    capabilities: tuple[Capability, ...] = ()
    allowed_detour_place_ids: frozenset[str] = frozenset()
    conditions: tuple[str, ...] = ()
    status: PlanStatus = PlanStatus.OPEN
    version: int = 1

    def __post_init__(self) -> None:
        for name in ("created_at", "start_at", "base_end_at", "accept_until"):
            _require_aware(f"Plan.{name}", getattr(self, name))
        if self.base_end_at < self.start_at:
            raise ValueError("Plan.base_end_at jest przed start_at")
        for name in ("extra_budget_minutes", "max_requests", "max_cost_grosz"):
            _require_non_negative(f"Plan.{name}", getattr(self, name))
        if not self.stops:
            raise ValueError("Plan musi mieć co najmniej jeden punkt")
        indexes = [stop.order_index for stop in self.stops]
        if len(set(indexes)) != len(indexes):
            raise ValueError("Plan.stops: powtórzony order_index")
        if Mode(self.mode) is Mode.TOGETHER and len(self.stops) != 1:
            raise ValueError("Plan Together ma dokładnie jeden publiczny punkt (§6)")
        # Normalizacja: enumy także z napisów z bazy, punkty w kolejności trasy, zbiory jako frozenset.
        object.__setattr__(self, "mode", Mode(self.mode))
        object.__setattr__(self, "status", PlanStatus(self.status))
        object.__setattr__(self, "stops", tuple(sorted(self.stops, key=lambda stop: stop.order_index)))
        object.__setattr__(self, "allowed_detour_place_ids", frozenset(self.allowed_detour_place_ids))

    @property
    def place_ids(self) -> tuple[str, ...]:
        """Trasa bazowa w kolejności (Along) albo jeden punkt (Together)."""
        return tuple(stop.place_id for stop in self.stops)

    @property
    def allowed_place_ids(self) -> frozenset[str]:
        """Punkty, w których wolno obsłużyć potrzebę: trasa bazowa + jawnie dopuszczone odbicia."""
        return frozenset(self.place_ids) | self.allowed_detour_place_ids

    @property
    def window_end_at(self) -> datetime:
        """Najpóźniejszy koniec z dodatkowym budżetem; twarda granica planu (§4.4 pkt 3)."""
        return self.base_end_at + timedelta(minutes=self.extra_budget_minutes)

    def capability(self, tag: str) -> Capability | None:
        return next((cap for cap in self.capabilities if cap.tag == tag), None)


@dataclass(frozen=True, slots=True)
class Need:
    id: str
    requester_id: str
    community_id: str
    title: str
    required_tags: frozenset[str]
    allowed_modes: frozenset[Mode]
    service_place_id: str
    earliest_at: datetime
    deadline_at: datetime
    service_minutes: int
    handover_place_id: str | None = None
    quantity: int = 1
    estimated_cost_grosz: int = 0
    max_cost_grosz: int = 0
    status: NeedStatus = NeedStatus.OPEN
    version: int = 1

    def __post_init__(self) -> None:
        _require_aware("Need.earliest_at", self.earliest_at)
        _require_aware("Need.deadline_at", self.deadline_at)
        if self.deadline_at < self.earliest_at:
            raise ValueError("Need.deadline_at jest przed earliest_at")
        for name in ("service_minutes", "quantity", "estimated_cost_grosz", "max_cost_grosz"):
            _require_non_negative(f"Need.{name}", getattr(self, name))
        if not self.allowed_modes:
            raise ValueError("Need.allowed_modes nie może być puste")
        object.__setattr__(self, "status", NeedStatus(self.status))
        object.__setattr__(self, "required_tags", frozenset(self.required_tags))
        object.__setattr__(self, "allowed_modes", frozenset(Mode(mode) for mode in self.allowed_modes))


@dataclass(frozen=True, slots=True)
class Reservation:
    """Potwierdzone zobowiązanie (atomowa rezerwacja z §7 on_accept)."""

    id: str
    plan_id: str
    need_id: str
    assignment_id: str
    start_at: datetime
    end_at: datetime
    extra_minutes: int
    cost_grosz: int = 0
    status: ReservationStatus = ReservationStatus.ACTIVE

    def __post_init__(self) -> None:
        _require_aware("Reservation.start_at", self.start_at)
        _require_aware("Reservation.end_at", self.end_at)
        if self.end_at < self.start_at:
            raise ValueError("Reservation.end_at jest przed start_at")
        _require_non_negative("Reservation.extra_minutes", self.extra_minutes)
        _require_non_negative("Reservation.cost_grosz", self.cost_grosz)
        object.__setattr__(self, "status", ReservationStatus(self.status))

    @property
    def active(self) -> bool:
        return self.status is ReservationStatus.ACTIVE


@dataclass(frozen=True, slots=True)
class Block:
    """Blokada jest jednokierunkowa w danych, ale wyklucza dopasowanie w obie strony (§4.4 pkt 1)."""

    blocker_id: str
    blocked_id: str


@dataclass(frozen=True, slots=True)
class World:
    """Stan potrzebny do sprawdzenia ograniczeń: użytkownicy, punkty, blokady i rezerwacje.

    ``tag_requirements`` mapuje tag rezultatu (np. ``naprawa_odziezy``) na zbiór tagów zdolności,
    które plan musi mieć, żeby ten rezultat był wykonalny (np. ``{"maszyna_do_szycia"}``), §3.2.
    Tag bez wpisu jest spełniony tylko przez zdolność lub action_tag o tej samej nazwie.
    """

    users: dict[str, User] = field(default_factory=dict)
    places: dict[str, Place] = field(default_factory=dict)
    blocks: tuple[Block, ...] = ()
    reservations: tuple[Reservation, ...] = ()
    tag_requirements: dict[str, frozenset[str]] = field(default_factory=dict)

    def is_blocked(self, user_a: str, user_b: str) -> bool:
        return any({block.blocker_id, block.blocked_id} == {user_a, user_b} for block in self.blocks)

    def active_reservations(
        self, *, plan_id: str | None = None, need_id: str | None = None
    ) -> tuple[Reservation, ...]:
        return tuple(
            reservation
            for reservation in self.reservations
            if reservation.active
            and (plan_id is None or reservation.plan_id == plan_id)
            and (need_id is None or reservation.need_id == need_id)
        )


class StepKind(StrEnum):
    BASE = "BASE"  # część planu, który gospodarz i tak realizuje
    EXTRA = "EXTRA"  # dodatkowa obsługa lub przekazanie dla potrzeby


@dataclass(frozen=True, slots=True)
class Step:
    """Krok propozycji: punkt trasy (Along) albo okno na osi czasu (Together)."""

    kind: StepKind
    place_id: str
    start_at: datetime
    end_at: datetime
    label: str
    need_ids: tuple[str, ...] = ()


@dataclass(frozen=True, slots=True)
class Option:
    """Wykonalna propozycja dla zestawu potrzeb (kontrakt: obiekt ``Option``).

    Minuty są szacunkiem (``estimated``), nie pomiarem; delta = proposed − baseline.
    """

    need_ids: tuple[str, ...]
    baseline_minutes: int
    proposed_minutes: int
    delta_minutes: int
    start_at: datetime
    end_at: datetime
    steps: tuple[Step, ...]
    explanation: str
    earliest_deadline_at: datetime
    estimated: bool = True
