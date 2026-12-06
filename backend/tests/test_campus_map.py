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
BUILDING_BOXES = [
    (
        b["id"],
        b["polygon"],
        min(p[0] for p in b["polygon"]),
        max(p[0] for p in b["polygon"]),
        min(p[1] for p in b["polygon"]),
        max(p[1] for p in b["polygon"]),
    )
    for b in BUILDINGS
]
PLACES = {p["id"]: p for p in CAMPUS_MAP["places"]}
ROUTES = CAMPUS_MAP["routes"]


def _load_script(name):
    script = Path(__file__).resolve().parents[1] / "scripts" / f"{name}.py"
    spec = importlib.util.spec_from_file_location(f"{name}_script", script)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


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
        (bid, point)
        for point in walk(route["path"])
        for bid, poly, x0, x1, y0, y1 in BUILDING_BOXES
        if x0 <= point[0] <= x1 and y0 <= point[1] <= y1 and point_in_polygon(point, poly)
    ]
    assert inside == []


@pytest.mark.parametrize("route", ROUTES, ids=lambda r: f"{r['from_place_id']}-{r['to_place_id']}")
def test_minutes_follow_meters_and_path_starts_and_ends_at_places(route):
    length = sum(math.dist(a, b) for a, b in zip(route["path"], route["path"][1:], strict=False))
    assert abs(length - route["meters"]) <= 1
    assert route["travel_minutes"] == max(1, round(route["meters"] / CAMPUS_MAP["walk_m_per_min"]))
    assert route["path"][0] == PLACES[route["from_place_id"]]["point"]
    assert route["path"][-1] == PLACES[route["to_place_id"]]["point"]


def _dist_to_segment(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    length_sq = dx * dx + dy * dy
    if length_sq == 0:
        return math.dist(p, a)
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length_sq))
    return math.dist(p, (a[0] + t * dx, a[1] + t * dy))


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
        if place["entrance_id"] is not None:
            assert place["entrance_id"] in {e["id"] for e in building["entrances"]}
        poly = building["polygon"]
        nearest_edge = min(
            _dist_to_segment(place["point"], poly[i], poly[(i + 1) % len(poly)]) for i in range(len(poly))
        )
        assert nearest_edge < 10  # tuż przy ścianie swojego budynku, nie gdzieś na kampusie


def test_parking_from_the_board_is_not_an_obstacle():
    # B22 na boardzie to dziś parking: nie ma go w budynkach, a powód jest jawny w pliku.
    assert "B22" not in {b["id"] for b in BUILDINGS}
    assert "B22" in {e["id"] for e in CAMPUS_MAP["excluded"]}


def test_seed_uses_exactly_the_map_points_and_minutes():
    assert [p[0] for p in seed.PLACES] == list(PLACES)
    assert {(a, b): m for a, b, m in seed.EDGES} == {
        (r["from_place_id"], r["to_place_id"]): r["travel_minutes"] for r in ROUTES
    }


def test_committed_file_is_what_the_script_builds():
    # Plik w repo to wynik skryptu (deterministycznie), nie ręczna edycja liczb.
    assert _load_script("campus_map").build() == CAMPUS_MAP


def test_map_endpoint_serves_geometry_and_places_match(demo):
    body = demo.get("/api/map").json()
    assert body["units"] == "m"
    assert len(body["buildings"]) == len(BUILDINGS) and len(body["routes"]) == len(ROUTES)
    assert len(body["buildings"]) >= 100 and "terrain" in body
    assert "OpenStreetMap" in body["source"]["calibration"]
    places = {p["id"]: p for p in demo.get("/api/places").json()["places"]}
    assert {pid: (p["x"], p["y"]) for pid, p in places.items()} == {
        pid: (p["x"], p["y"]) for pid, p in PLACES.items()
    }


def test_heights_come_from_gugik_parts_that_overlap_the_outline():
    with_height = [b for b in BUILDINGS if b["height_m"] is not None]
    assert len(with_height) >= 35  # GUGiK pokrywa prawie cały kampus; brak danych to jawne null
    share = _load_script("campus_map").overlap_share
    shares = []
    for b in BUILDINGS:
        assert b["height_source"] in {"gugik", "gugik_nearest", None}
        if b["height_m"] is None:
            assert b["parts"] == [] and b["max_height_m"] is None
            continue
        assert 0 < b["height_m"] <= b["max_height_m"] == max(p["height_m"] for p in b["parts"])
        if b["height_source"] == "gugik":
            shares += [share(p["polygon"], b["polygon"]) for p in b["parts"]]
    # Niezależne źródło (PUWG 1992) zgadza się z kalibracją z OSM: bryły leżą w obrysach Igora.
    assert sorted(shares)[len(shares) // 2] > 0.75


def test_aeii_tower_is_the_tallest_building_on_the_map():
    # Wieża Wydziału AEiI (10 pięter) to najwyższy budynek kampusu: kontrola dopasowania brył do budynków.
    tallest = max(BUILDINGS, key=lambda b: b["max_height_m"] or 0)
    assert tallest["id"] == "B27" and tallest["max_height_m"] > 30


def test_puwg92_projection_central_meridian():
    module = _load_script("campus_heights")
    lat, lon = module.puwg92_to_lat_lon(500000, 273500)
    assert abs(lon - 19.0) < 1e-9 and 50.0 < lat < 50.5
    # Kampus (ok. 18,676 E): na zachód od południka 19°, więc easting < 500 km.
    lat, lon = module.puwg92_to_lat_lon(477000, 269300)
    assert 18.67 < lon < 18.69 and 50.28 < lat < 50.30
