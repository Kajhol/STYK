"""Mapa kampusu: wygenerowany plik jest spójny z budynkami, seedem i API."""

import importlib.util
import math
from itertools import combinations
from pathlib import Path

import pytest

from app.campus.data import CAMPUS_MAP
from app.campus.routing import point_in_polygon
from app.db import seed

BUILDINGS = CAMPUS_MAP["buildings"]
PLACES = {p["id"]: p for p in CAMPUS_MAP["places"]}
ROUTES = CAMPUS_MAP["routes"]


def walk(path, step=0.25):
    for a, b in zip(path, path[1:], strict=False):
        n = int(math.dist(a, b) / step) + 1
        for i in range(n + 1):
            yield (a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)


def test_every_pair_of_places_has_a_route():
    pairs = {frozenset((r["from_place_id"], r["to_place_id"])) for r in ROUTES}
    assert pairs == {frozenset(pair) for pair in combinations(PLACES, 2)}


@pytest.mark.parametrize("route", ROUTES, ids=lambda r: f"{r['from_place_id']}-{r['to_place_id']}")
def test_no_route_goes_through_a_building(route):
    # Niezależne sprawdzenie co 25 cm, a nie ta sama funkcja, która budowała graf.
    inside = [
        (b["id"], point)
        for point in walk(route["path"])
        for b in BUILDINGS
        if point_in_polygon(point, b["polygon"])
    ]
    assert inside == []


@pytest.mark.parametrize("route", ROUTES, ids=lambda r: f"{r['from_place_id']}-{r['to_place_id']}")
def test_minutes_follow_meters_and_path_starts_and_ends_at_places(route):
    length = sum(math.dist(a, b) for a, b in zip(route["path"], route["path"][1:], strict=False))
    assert abs(length - route["meters"]) <= 1
    assert route["travel_minutes"] == max(1, round(route["meters"] / CAMPUS_MAP["walk_m_per_min"]))
    assert route["path"][0] == PLACES[route["from_place_id"]]["point"]
    assert route["path"][-1] == PLACES[route["to_place_id"]]["point"]


def test_places_stand_outside_buildings_next_to_their_building():
    by_id = {b["id"]: b for b in BUILDINGS}
    for place in PLACES.values():
        assert not any(point_in_polygon(place["point"], b["polygon"]) for b in BUILDINGS)
        assert place["description"]
        if place["osm_node"] is not None:  # obiekt z OpenStreetMap (sklep, paczkomat), bez budynku z mapy
            assert place["building_id"] is None
            x, y = place["point"]
            assert 0 <= x <= CAMPUS_MAP["width"] and 0 <= y <= CAMPUS_MAP["height"]
            continue
        building = by_id[place["building_id"]]
        assert place["entrance_id"] in {e["id"] for e in building["entrances"]}
        nearest = min(math.dist(place["point"], corner) for corner in building["polygon"])
        assert nearest < 60  # przy swoim budynku, nie gdzieś na kampusie


def test_parking_from_the_board_is_not_an_obstacle():
    # B22 na boardzie to dziś parking: nie ma go w budynkach, a powód jest jawny w pliku.
    assert "B22" not in {b["id"] for b in BUILDINGS}
    assert [e["id"] for e in CAMPUS_MAP["excluded"]] == ["B22"]


def test_seed_uses_exactly_the_map_points_and_minutes():
    assert [p[0] for p in seed.PLACES] == list(PLACES)
    assert {(a, b): m for a, b, m in seed.EDGES} == {
        (r["from_place_id"], r["to_place_id"]): r["travel_minutes"] for r in ROUTES
    }


def test_committed_file_is_what_the_script_builds():
    # Plik w repo to wynik skryptu (deterministycznie), nie ręczna edycja liczb.
    script = Path(__file__).resolve().parents[1] / "scripts" / "campus_map.py"
    spec = importlib.util.spec_from_file_location("campus_map_script", script)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    assert module.build() == CAMPUS_MAP


def test_map_endpoint_serves_geometry_and_places_match(demo):
    body = demo.get("/api/map").json()
    assert body["units"] == "m" and len(body["buildings"]) == 40 and len(body["routes"]) == len(ROUTES)
    assert "OpenStreetMap" in body["source"]["calibration"]
    places = {p["id"]: p for p in demo.get("/api/places").json()["places"]}
    assert {pid: (p["x"], p["y"]) for pid, p in places.items()} == {
        pid: (p["x"], p["y"]) for pid, p in PLACES.items()
    }
