"""Fixtures scenariuszy demo A (Along) i B (Together) dla testów silnika (FUSION_Concept §9).

Dane jawnie fikcyjne, zgodne z ``contract/fixtures`` (te same ID, punkty, czasy i krawędzie).
Budujemy je jako zwykłe obiekty modelu, bez bazy: silnik testujemy w izolacji.
"""

from __future__ import annotations

from dataclasses import replace
from datetime import datetime

from app.clock import parse_iso
from app.db import seed
from app.engine.model import (
    Capability,
    CapabilityType,
    Edge,
    Mode,
    Need,
    Place,
    Plan,
    PlanStop,
    User,
    World,
)

COMMUNITY = "kampus_demo"


def at(hhmm: str) -> datetime:
    """Czas 6.12.2026 w strefie Warszawy (jak w kontrakcie), zwracany w UTC."""
    return parse_iso(f"2026-12-06T{hhmm}:00+01:00")


PLACES = {
    place.id: place
    for place in (
        Place("akademik", COMMUNITY, "Akademik, wejście główne", x=10, y=72),
        Place("ksero", COMMUNITY, "Ksero przy bibliotece", x=36, y=38),
        Place("sklep", COMMUNITY, "Żabka przy Mrowisku", x=62, y=60),
        Place("wydzial", COMMUNITY, "Wydział, hol", x=90, y=24),
        Place("paczkomat", COMMUNITY, "Punkt odbioru paczek", x=70, y=90),
        Place("pracownia", COMMUNITY, "Akademik, pracownia wspólna", x=18, y=50),
        Place("kuchnia", COMMUNITY, "Akademik, kuchnia wspólna", x=24, y=86),
        Place("pokoj_12", COMMUNITY, "Pokój prywatny", public_zone=False),
    )
}

# Mały, schematyczny graf do testów samego algorytmu (punkty pośrednie, brak krawędzi, itp.).
EDGES = (
    Edge("akademik", "ksero", 5),
    Edge("ksero", "sklep", 6),
    Edge("sklep", "wydzial", 7),
    Edge("sklep", "paczkomat", 6),
)

# Krawędzie z mapy kampusu (A* wokół budynków, scripts/campus_map.py): te same co w seedzie i w
# contract/fixtures. Testy porównujące silnik z kontraktem liczą na nich.
MAP_EDGES = tuple(Edge(a, b, minutes) for a, b, minutes in seed.EDGES)
# Kolejność przystanków planu Tomka w seedzie (na prawdziwej mapie: Akademik -> Żabka -> Ksero -> Wydział).
MAP_ALONG_STOPS = tuple(PlanStop(place, i) for i, place in enumerate(seed.PLANS[0]["place_ids"]))

USERS = {
    user.id: user
    for user in (
        User("u_tomek", "Tomek", COMMUNITY),
        User("u_julia", "Julia", COMMUNITY),
        User("u_adam", "Adam", COMMUNITY),
        User("u_michal", "Michał", COMMUNITY),
        User("u_kasia", "Kasia", COMMUNITY),
        User("u_ola", "Ola", COMMUNITY),
        User("u_obcy", "Obcy", "inny_kampus"),
    )
}

# Tag rezultatu -> zdolności, które go umożliwiają (§3.2). W 2.4 to samo pochodzi z seeda/presetów.
TAG_REQUIREMENTS = {
    "przekazanie": frozenset({"odbior"}),
    "wydruk": frozenset({"odbior"}),
    "naprawa_odziezy": frozenset({"maszyna_do_szycia"}),
    "nauka_gotowania": frozenset({"gotowanie"}),
}


def world(**changes) -> World:
    base = World(users=dict(USERS), places=dict(PLACES), tag_requirements=dict(TAG_REQUIREMENTS))
    return replace(base, **changes)


# --- Scenariusz A: Along -------------------------------------------------------------------

NOW_A = at("10:00")

PLAN_ALONG = Plan(
    id="along_01",
    host_id="u_tomek",
    community_id=COMMUNITY,
    mode=Mode.ALONG,
    action_tag="ksero",
    title="Idę na ksero, potem na wydział",
    created_at=at("10:00"),
    start_at=at("10:15"),
    base_end_at=at("10:33"),
    accept_until=at("10:15"),
    extra_budget_minutes=8,
    max_requests=3,
    max_cost_grosz=0,
    stops=tuple(
        PlanStop(place, index) for index, place in enumerate(("akademik", "ksero", "sklep", "wydzial"))
    ),
    capabilities=(Capability("odbior", CapabilityType.TASK, quantity=3, label="Odbiór i przekazanie"),),
)


def _along_need(need_id: str, requester: str, tags: set[str], service_place: str, **changes) -> Need:
    need = Need(
        id=need_id,
        requester_id=requester,
        community_id=COMMUNITY,
        title=need_id,
        required_tags=frozenset(tags),
        allowed_modes=frozenset({Mode.ALONG}),
        service_place_id=service_place,
        handover_place_id="wydzial",
        earliest_at=at("10:00"),
        deadline_at=at("10:45"),
        service_minutes=2,
    )
    return replace(need, **changes)


PRINT = _along_need("print_01", "u_julia", {"odbior", "wydruk"}, "ksero")
BATTERY = _along_need("battery_01", "u_adam", {"odbior"}, "sklep")
HANDOVER = _along_need("handover_01", "u_michal", {"przekazanie"}, "akademik")
PARCEL = _along_need("parcel_01", "u_kasia", {"odbior"}, "paczkomat", deadline_at=at("11:00"))


# --- Scenariusz B: Together ----------------------------------------------------------------

NOW_B = at("16:00")

PLAN_TOGETHER = Plan(
    id="together_01",
    host_id="u_ola",
    community_id=COMMUNITY,
    mode=Mode.TOGETHER,
    action_tag="szycie",
    title="Przerabiam ubrania",
    created_at=at("16:00"),
    start_at=at("18:00"),
    base_end_at=at("18:45"),
    accept_until=at("17:45"),
    extra_budget_minutes=15,
    max_requests=2,
    max_cost_grosz=0,
    stops=(PlanStop("pracownia", 0),),
    capabilities=(
        Capability("maszyna_do_szycia", CapabilityType.ITEM, quantity=1, label="Maszyna do szycia"),
        Capability("szycie_podstawy", CapabilityType.SKILL, quantity=1, label="Podstawy szycia"),
    ),
)


def _together_need(need_id: str, requester: str, earliest: str, minutes: int, **changes) -> Need:
    need = Need(
        id=need_id,
        requester_id=requester,
        community_id=COMMUNITY,
        title=need_id,
        required_tags=frozenset({"naprawa_odziezy"}),
        allowed_modes=frozenset({Mode.TOGETHER}),
        service_place_id="pracownia",
        earliest_at=at(earliest),
        deadline_at=at("19:00"),
        service_minutes=minutes,
    )
    return replace(need, **changes)


PANTS = _together_need("pants_01", "u_julia", "18:45", 10, title="Chcę naprawić spodnie")
POCKET = _together_need("pocket_01", "u_adam", "18:55", 5, title="Chcę zaszyć kieszeń")
