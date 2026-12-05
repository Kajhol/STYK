"""Buduje mapę kampusu dla STYK: budynki, punkty planów i piesze trasy A* (uruchamiane offline).

    cd backend
    python scripts/campus_map.py            # zapisuje app/campus/campus_map.json

Wejście: ``data/campus/campus_nogo.json``, czyli obrysy budynków i wejścia narysowane przez Igora
na Miro (piksele boardu). Skrypt:

1. przelicza piksele na metry kalibracją dopasowaną do obrysów budynków z OpenStreetMap
   (``scripts/calibrate_osm.py``, wynik wpisany niżej w ``CALIBRATION``);
2. przypina punkty STYK (ksero, sklep, wydział...) do wejść konkretnych budynków (``PINS``);
3. buduje graf widoczności wokół budynków i liczy A* między każdą parą punktów;
4. zapisuje trasy (metry, minuty, linia łamana) i geometrię budynków do ``app/campus/campus_map.json``.

W czasie działania nic z tego nie jest liczone: seed bierze z pliku punkty i krawędzie (minuty),
a silnik liczy po nich Dijkstrą (``app/engine/graph.py``). Minuty to szacunek: długość trasy
przez tempo marszu, bez schodów, przejść dla pieszych i czekania na światłach.
"""

from __future__ import annotations

import json
import math
import sys
from itertools import combinations
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app.campus.routing import (  # noqa: E402
    Obstacle,
    astar,
    nearest_outline_point,
    offset_vertices,
    outward_point,
    point_in_polygon,
    visibility_graph,
)

SOURCE = BACKEND / "data" / "campus" / "campus_nogo.json"
OUTPUT = BACKEND / "app" / "campus" / "campus_map.json"

# Piksele Miro -> metry (lokalny układ: x na wschód, y na południe), dopasowanie ICP obrysów Igora
# do obrysów budynków Politechniki z OpenStreetMap (scripts/calibrate_osm.py, 5.12.2026).
# Mediana odchyłki konturów 5,1 m; obrót -1,82° (board Miro był prawie zorientowany na północ).
CALIBRATION = {
    "meters_per_px": 0.91346,
    "rotation_deg": -1.824,
    "translation_m": (-1480.55, -13884.32),
    # Środek lokalnego układu OSM (do przeliczenia na stopnie, gdyby front chciał podkład mapy).
    "origin_lat": 50.290,
    "origin_lon": 18.676,
}
MARGIN_M = 20.0
WALK_M_PER_MIN = 80  # ok. 4,8 km/h, spokojny marsz
NODE_OFFSET_M = 1.5  # węzły trzymamy półtora metra od ścian, żeby trasa nie szła „po murze”

# Nazwy z OpenStreetMap (budynek OSM, w którym leży większość obrysu Igora). None = brak pewnej nazwy.
NAMES = {
    "B02": "Wydział Inżynierii Środowiska i Energetyki, budynek C",
    "B03": "„Szara chemia”",
    "B05": "Wydział Inżynierii Środowiska i Energetyki, budynek B",
    "B06": "Laboratorium cieplnych procesów wysokotemperaturowych",
    "B07": "Wydział Inżynierii Środowiska i Energetyki, budynek A",
    "B08": "Centrum Nowych Technologii",
    "B09": "Hala Maszyn Cieplnych",
    "B10": "„Czerwona chemia”",
    "B11": "Wydział Architektury",
    "B12": "Wydział Mechaniczny Technologiczny",
    "B16": "Centrum Edukacyjno-Kongresowe",
    "B18": "Wydział Chemiczny",
    "B19": "Biblioteka Główna Politechniki Śląskiej",
    "B21": "Wydział Górnictwa, Inżynierii Bezpieczeństwa i Automatyki Przemysłowej",
    "B22": "Pawilon handlowy",
    "B23": "Wydział Budownictwa",
    "B25": "Hala „Nowa”, Ośrodek Sportu",
    "B26": "Wydział Elektryczny, budynek B",
    "B27": "Wydział Automatyki, Elektroniki i Informatyki",
    "B28": "Stołówka „Na Łużyckiej”",
    "B30": "Domy studenckie przy ul. Łużyckiej",
    "B31": "Lodowisko „Tafla”",
    "B32": "Dom Studencki „Barbara”",
    "B33": "Ośrodek Sportu Politechniki Śląskiej",
    "B34": "Dom Studencki „Ondraszek”",
    "B35": "Dom Studencki „Strzecha”",
    "B36": "Dom Studencki „Elektron”",
    "B37": "Dom Studencki „Karolinka”",
    "B39": "Dom Studencki „Sezam”",
    "B40": "Dom Studencki „Karlik”",
    "B41": "Centrum Kultury Studenckiej „Mrowisko”",
}

# Punkty STYK (id i etykiety jak w seedzie) przypięte do wejść budynków. Przypisanie jest
# przykładowe (dane demo są fikcyjne), ale budynki i odległości między nimi są prawdziwe.
# Budynek bez znanego wejścia: najbliższy punkt obrysu względem punktu ``toward`` (README Igora).
PINS = (
    ("akademik", "Akademik, wejście główne", "B35", "B35-E1", None),
    ("ksero", "Ksero przy bibliotece", "B19", "B19-E2", None),
    ("sklep", "Sklep elektroniczny", "B22", None, "ksero"),
    ("wydzial", "Wydział, hol", "B27", "B27-E1", None),
    ("paczkomat", "Punkt odbioru paczek", "B41", "B41-E1", None),
    ("pracownia", "Akademik, pracownia wspólna", "B36", "B36-E1", None),
    ("kuchnia", "Akademik, kuchnia wspólna", "B39", "B39-E1", None),
)


def to_meters(point: list[float]) -> tuple[float, float]:
    s = CALIBRATION["meters_per_px"]
    th = math.radians(CALIBRATION["rotation_deg"])
    tx, ty = CALIBRATION["translation_m"]
    x, y = point
    return (s * (math.cos(th) * x - math.sin(th) * y) + tx, s * (math.sin(th) * x + math.cos(th) * y) + ty)


def r1(p: tuple[float, float]) -> list[float]:
    return [round(p[0], 1), round(p[1], 1)]


def build() -> dict:
    raw = json.loads(SOURCE.read_text(encoding="utf-8"))["buildings"]
    converted = [
        {
            "id": b["id"],
            "polygon": [to_meters(p) for p in b["polygon"]],
            "holes": [[to_meters(p) for p in hole] for hole in b.get("holes", [])],
            "entrances": [
                {
                    "id": e["id"],
                    "door": [to_meters(p) for p in e["door"]],
                    "courtyard": e["courtyard"],
                }
                for e in b["entrances"]
            ],
        }
        for b in raw
    ]
    xs = [x for b in converted for x, _ in b["polygon"]]
    ys = [y for b in converted for _, y in b["polygon"]]
    ox, oy = min(xs) - MARGIN_M, min(ys) - MARGIN_M
    width, height = max(xs) - ox + MARGIN_M, max(ys) - oy + MARGIN_M

    def shift(p: tuple[float, float]) -> tuple[float, float]:
        return (p[0] - ox, p[1] - oy)

    for b in converted:
        b["polygon"] = [shift(p) for p in b["polygon"]]
        b["holes"] = [[shift(p) for p in hole] for hole in b["holes"]]
        for e in b["entrances"]:
            e["door"] = [shift(p) for p in e["door"]]
            e["point"] = outward_point(tuple(e["door"]), b["polygon"], NODE_OFFSET_M)
    by_id = {b["id"]: b for b in converted}
    # Dziedziniec (``holes``) jest dostępny tylko przez budynek, więc dla tras budynek to pełna przeszkoda.
    obstacles = [Obstacle.of(b["polygon"]) for b in converted]

    pins: dict[str, dict] = {}
    for place_id, label, building_id, entrance_id, toward in PINS:
        building = by_id[building_id]
        if entrance_id is not None:
            entrance = next(e for e in building["entrances"] if e["id"] == entrance_id)
            assert not entrance["courtyard"], entrance_id
            point = entrance["point"]
        else:
            target = pins[toward]["point"]
            _, edge = nearest_outline_point(building["polygon"], target)
            point = outward_point(edge, building["polygon"], NODE_OFFSET_M)
            # Środek najbliższej ściany, nie róg: tam realnie są drzwi małego pawilonu.
        assert not any(point_in_polygon(point, o.polygon) for o in obstacles), place_id
        pins[place_id] = {
            "label": label,
            "building_id": building_id,
            "entrance_id": entrance_id,
            "point": point,
        }

    corners = [
        p
        for b in converted
        for p in offset_vertices(b["polygon"], NODE_OFFSET_M)
        if 0 <= p[0] <= width
        and 0 <= p[1] <= height
        and not any(point_in_polygon(p, o.polygon) for o in obstacles)
    ]
    place_ids = list(pins)
    nodes = [pins[pid]["point"] for pid in place_ids] + corners
    adjacency = visibility_graph(nodes, obstacles)

    routes = []
    for i, j in combinations(range(len(place_ids)), 2):
        found = astar(nodes, adjacency, i, j)
        if found is None:  # nieosiągalne = brak krawędzi, nigdy linia prosta
            continue
        meters, path = found
        routes.append(
            {
                "from_place_id": place_ids[i],
                "to_place_id": place_ids[j],
                "meters": round(meters),
                "travel_minutes": max(1, round(meters / WALK_M_PER_MIN)),
                "path": [r1(nodes[k]) for k in path],
            }
        )

    span = max(width, height)
    s = CALIBRATION
    return {
        "source": {
            "buildings": "Obrysy i wejścia: Igor (zespół STYK), board Miro, wersja z 5.12.2026.",
            "calibration": (
                "Skala i nazwy budynków dopasowane do OpenStreetMap; © OpenStreetMap contributors (ODbL)."
            ),
            "routes": "A* na grafie widoczności wokół budynków (scripts/campus_map.py).",
            "estimate": "Minuty to szacunek: długość trasy / 80 m na minutę.",
        },
        "units": "m",
        "y_axis": "down",
        "width": round(width, 1),
        "height": round(height, 1),
        "walk_m_per_min": WALK_M_PER_MIN,
        "georef": {
            "note": (
                "lat = origin_lat - (y + offset_y) / 110540; "
                "lon = origin_lon + (x + offset_x) / m_per_deg_lon"
            ),
            "origin_lat": s["origin_lat"],
            "origin_lon": s["origin_lon"],
            "offset_m": r1((ox, oy)),
            "m_per_deg_lat": 110540,
            "m_per_deg_lon": round(111320 * math.cos(math.radians(s["origin_lat"])), 1),
        },
        "buildings": [
            {
                "id": b["id"],
                "name": NAMES.get(b["id"]),
                "polygon": [r1(p) for p in b["polygon"]],
                "holes": [[r1(p) for p in hole] for hole in b["holes"]],
                "entrances": [
                    {
                        "id": e["id"],
                        "point": r1(e["point"]),
                        "door": [r1(p) for p in e["door"]],
                        "courtyard": e["courtyard"],
                    }
                    for e in b["entrances"]
                ],
            }
            for b in converted
        ],
        "places": [
            {
                "id": pid,
                "label": pin["label"],
                "building_id": pin["building_id"],
                "entrance_id": pin["entrance_id"],
                "point": r1(pin["point"]),
                # Ten sam punkt w siatce 0–100 (proporcje zachowane), jak dotąd w /api/places.
                "x": round(pin["point"][0] / span * 100, 1),
                "y": round(pin["point"][1] / span * 100, 1),
            }
            for pid, pin in pins.items()
        ],
        "routes": routes,
    }


def main() -> None:
    data = build()
    OUTPUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    counts = f"{len(data['buildings'])} budynków, {len(data['routes'])} tras"
    print(f"Zapisano {OUTPUT.relative_to(BACKEND)}: {counts}")
    for route in data["routes"]:
        pair = f"{route['from_place_id']:>10} -> {route['to_place_id']:<10}"
        print(f"  {pair} {route['meters']:>5} m  {route['travel_minutes']:>2} min")


if __name__ == "__main__":
    main()
