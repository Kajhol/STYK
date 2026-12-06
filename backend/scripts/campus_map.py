"""Buduje mapę kampusu dla STYK: budynki, punkty planów i piesze trasy A* (uruchamiane offline).

    cd backend
    python scripts/campus_map.py            # zapisuje app/campus/campus_map.json

Wejście: ``data/campus/campus_nogo.json``, czyli obrysy budynków i wejścia narysowane przez Igora
na Miro (piksele boardu). Skrypt:

1. przelicza piksele na metry kalibracją dopasowaną do obrysów budynków z OpenStreetMap
   (``scripts/calibrate_osm.py``, wynik wpisany niżej w ``CALIBRATION``);
2. przypina punkty STYK do wejść budynków albo do obiektów z OpenStreetMap (``PINS``);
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
    outward_point,
    point_in_polygon,
    segment_blocked,
    signed_area,
)

SOURCE = BACKEND / "data" / "campus" / "campus_nogo.json"
HEIGHTS = BACKEND / "data" / "campus" / "heights_gugik.json"  # scripts/campus_heights.py (GUGiK LoD1)
CONTEXT = BACKEND / "data" / "campus" / "campus_context.json"  # scripts/campus_context.py (OSM teren i drogi)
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
HEIGHT_SAMPLE_M = 1.0  # siatka do liczenia, jaka część bryły GUGiK leży w obrysie Igora
MIN_OVERLAP = 0.3  # bryła należy do budynku, jeśli co najmniej 30% jej podstawy jest w obrysie
# Gdy obrys z boardu jest przesunięty względem GUGiK: najbliższa wolna bryła o podobnej powierzchni.
NEAREST_MAX_M = 20.0
NEAREST_AREA_RATIO = (0.5, 2.0)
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
    # Kaszubska 23: Biblioteka Główna i Wydział Matematyki Stosowanej (dobudowa z 2014 r.).
    "B19": "Wydział Matematyki Stosowanej i Biblioteka Główna",
    "B21": "Wydział Górnictwa, Inżynierii Bezpieczeństwa i Automatyki Przemysłowej",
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

# Adresy z OpenStreetMap (pierwszy adres budynku OSM, który pokrywa się z obrysem Igora).
ADDRESSES = {
    "B02": "ul. Konarskiego 22",
    "B05": "ul. Konarskiego 20",
    "B08": "ul. Konarskiego 22b",
    "B09": "ul. Zimnej Wody 9",
    "B12": "ul. Konarskiego 18a",
    "B16": "ul. Konarskiego 18c",
    "B19": "ul. Kaszubska 23",
    "B21": "ul. Akademicka 2",
    "B23": "ul. Akademicka 5",
    "B26": "ul. Akademicka 10",
    "B27": "ul. Akademicka 16",
    "B28": "ul. Łużycka 24",
    "B30": "ul. Łużycka 28",
    "B33": "ul. Akademicka 26",
    "B35": "ul. Kujawska 4",
    "B36": "ul. Kujawska 6",
    "B39": "ul. Pszczyńska 89A",
    "B40": "ul. Kujawska 10",
    "B41": "ul. Pszczyńska 85",
}

# Obrysy z boardu, których nie traktujemy jak budynek kampusu.
EXCLUDED = {
    "B22": "Na miejscu jest parking, budynku nie ma; da się tamtędy przejść.",
    "B01": "Poza granicą kampusu Politechniki Śląskiej (na północny wschód od DTŚ 902).",
    "B14": "Poza granicą kampusu Politechniki Śląskiej.",
}

# Punkty STYK (id jak w seedzie). Budynki, wejścia i sklepy są prawdziwe; aktywności w akademikach
# (pracownia, kuchnia) są przykładowe, jak całe dane demo. Punkt to albo wejście z mapy Igora
# (``building_id`` + ``entrance_id``), albo obiekt z OpenStreetMap (``osm_node`` + ``lat``/``lon``).
PINS = (
    {
        "id": "akademik",
        "label": "DS „Strzecha”, wejście",
        "description": "Dom Studencki „Strzecha”, ul. Kujawska 4. Punkt przed wejściem.",
        "building_id": "B35",
        "entrance_id": "B35-E1",
    },
    {
        "id": "ksero",
        "label": "Ksero na parterze AEiI",
        "description": (
            "Punkt ksero Dokument Serwis na parterze Wydziału AEiI, ul. Akademicka 16 "
            "(OpenStreetMap). Ten sam punkt wejścia co hol: dalej idzie się wewnątrz budynku."
        ),
        "building_id": "B27",
        "entrance_id": "B27-E1",
    },
    {
        "id": "sklep",
        "label": "Żabka przy Mrowisku",
        "description": "Sklep spożywczy obok CKS „Mrowisko”, ul. Pszczyńska (OpenStreetMap).",
        "osm_node": 11345970770,
        "lat": 50.2853947,
        "lon": 18.6765115,
    },
    {
        "id": "wydzial",
        "label": "Wydział AEiI, hol",
        "description": "Wydział AEiI, ul. Akademicka 16. Punkt przed wejściem, hol na parterze.",
        "building_id": "B27",
        "entrance_id": "B27-E1",
    },
    {
        "id": "paczkomat",
        "label": "Paczkomat InPost GLI13A",
        "description": "Paczkomat przy Wydziale Górnictwa, ul. Akademicka 2 (OpenStreetMap).",
        "osm_node": 8395443016,
        "lat": 50.2909249,
        "lon": 18.6723843,
    },
    {
        "id": "pracownia",
        "label": "DS „Elektron”, pracownia wspólna",
        "description": "Dom Studencki „Elektron”, ul. Kujawska 6. Pracownia przykładowa (dane demo).",
        "building_id": "B36",
        "entrance_id": "B36-E1",
    },
    {
        "id": "kuchnia",
        "label": "DS „Sezam”, kuchnia wspólna",
        "description": "Dom Studencki „Sezam”, ul. Pszczyńska 89A. Kuchnia przykładowa (dane demo).",
        "building_id": "B39",
        "entrance_id": "B39-E1",
    },
)


M_PER_DEG_LAT = 110540
M_PER_DEG_LON = 111320 * math.cos(math.radians(CALIBRATION["origin_lat"]))


def from_lat_lon(lat: float, lon: float) -> tuple[float, float]:
    """Stopnie -> lokalny układ OSM w metrach (ten sam, do którego kalibrujemy piksele)."""
    return (
        (lon - CALIBRATION["origin_lon"]) * M_PER_DEG_LON,
        -(lat - CALIBRATION["origin_lat"]) * M_PER_DEG_LAT,
    )


def to_meters(point: list[float]) -> tuple[float, float]:
    s = CALIBRATION["meters_per_px"]
    th = math.radians(CALIBRATION["rotation_deg"])
    tx, ty = CALIBRATION["translation_m"]
    x, y = point
    return (s * (math.cos(th) * x - math.sin(th) * y) + tx, s * (math.sin(th) * x + math.cos(th) * y) + ty)


def overlap_share(footprint: list[tuple[float, float]], poly: list[tuple[float, float]]) -> float:
    """Jaka część podstawy bryły leży w obrysie (próbkowanie siatką co ``HEIGHT_SAMPLE_M``)."""
    xs = [x for x, _ in footprint]
    ys = [y for _, y in footprint]
    px = [x for x, _ in poly]
    py = [y for _, y in poly]
    if max(xs) < min(px) or min(xs) > max(px) or max(ys) < min(py) or min(ys) > max(py):
        return 0.0
    inside = hits = 0
    step = HEIGHT_SAMPLE_M
    y = min(ys) + step / 2
    while y < max(ys):
        x = min(xs) + step / 2
        while x < max(xs):
            if point_in_polygon((x, y), footprint):
                inside += 1
                hits += point_in_polygon((x, y), poly)
            x += step
        y += step
    return hits / inside if inside else 0.0


def _centroid(poly: list[tuple[float, float]]) -> tuple[float, float]:
    return (sum(x for x, _ in poly) / len(poly), sum(y for _, y in poly) / len(poly))


def attach_heights(buildings: list[dict], shift) -> list[dict]:
    """Bryły GUGiK do budynków Igora; zwraca nieprzypisane bryły (do uzupełnienia pełnego kampusu)."""
    parts = [
        {"polygon": [shift((x, y)) for x, y in part["footprint"]], "height_m": part["height_m"]}
        for part in json.loads(HEIGHTS.read_text(encoding="utf-8"))["parts"]
    ]
    for b in buildings:
        b["parts"] = []
        b["height_source"] = None
    free = []
    for part in parts:
        share, best = max((overlap_share(part["polygon"], b["polygon"]), i) for i, b in enumerate(buildings))
        if share >= MIN_OVERLAP:
            buildings[best]["parts"].append(part)
            buildings[best]["height_source"] = "gugik"
        else:
            free.append(part)
    for b in buildings:
        if b["parts"]:
            continue
        area = abs(signed_area(b["polygon"]))
        candidates = [
            (math.dist(_centroid(part["polygon"]), _centroid(b["polygon"])), i)
            for i, part in enumerate(free)
            if NEAREST_AREA_RATIO[0] <= abs(signed_area(part["polygon"])) / area <= NEAREST_AREA_RATIO[1]
        ]
        distance, i = min(candidates, default=(math.inf, -1))
        if distance <= NEAREST_MAX_M:
            b["parts"].append(free.pop(i))
            b["height_source"] = "gugik_nearest"
    for b in buildings:
        weights = [(abs(signed_area(p["polygon"])), p["height_m"]) for p in b["parts"]]
        total = sum(w for w, _ in weights)
        # Jedna wysokość do wyciągnięcia obrysu: średnia ważona powierzchnią brył (None = brak danych).
        b["height_m"] = round(sum(w * h for w, h in weights) / total, 1) if total else None
        b["max_height_m"] = max((h for _, h in weights), default=None)
        b["parts"].sort(key=lambda p: (p["polygon"][0][0], p["polygon"][0][1]))
    return free


def _convex_corners(poly: list[tuple[float, float]]) -> list[tuple[float, float]]:
    """Tylko wierzchołki wypukłe (wklęsłe nigdy nie leżą na najkrótszej ścieżce widoczności)."""
    if len(poly) <= 3:
        return poly
    cw = signed_area(poly) > 0
    out = []
    n = len(poly)
    for i in range(n):
        a, b, c = poly[i - 1], poly[i], poly[(i + 1) % n]
        cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
        if (cross > 0.05) if cw else (cross < -0.05):
            out.append(b)
    return out or poly


def _simplify_ring(poly: list[tuple[float, float]], eps: float) -> list[tuple[float, float]]:
    """Uproszczenie wielokąta (np. okrągłej Areny) dla szybkiego grafu widoczności."""
    if len(poly) <= 4:
        return poly

    def dp(pts: list[tuple[float, float]]) -> list[tuple[float, float]]:
        if len(pts) <= 2:
            return pts
        a, b = pts[0], pts[-1]
        dx, dy = b[0] - a[0], b[1] - a[1]
        l2 = dx * dx + dy * dy
        best_i, best_d = 0, -1.0
        for i in range(1, len(pts) - 1):
            t = max(0.0, min(1.0, ((pts[i][0] - a[0]) * dx + (pts[i][1] - a[1]) * dy) / l2)) if l2 else 0.0
            d = math.dist(pts[i], (a[0] + t * dx, a[1] + t * dy))
            if d > best_d:
                best_i, best_d = i, d
        if best_d > eps:
            return dp(pts[: best_i + 1])[:-1] + dp(pts[best_i:])
        return [a, b]

    res = dp([*poly, poly[0]])[:-1]
    return res if len(res) >= 3 else poly


def r1(p: tuple[float, float]) -> list[float]:
    return [round(p[0], 1), round(p[1], 1)]


def fallback_building_point(building: dict, obstacles: list[Obstacle]) -> tuple[float, float]:
    """Punkt przy zewnętrznej ścianie budynku bez oznaczonego wejścia (np. B06), poza przeszkodami."""
    poly = building["polygon"]
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]
        candidate = outward_point((a, b), poly, NODE_OFFSET_M)
        if not any(point_in_polygon(candidate, o.polygon) for o in obstacles):
            return candidate
    raise AssertionError(f"Brak zewnętrznego punktu dla budynku {building['id']}")


def _build_street_graph(
    ctx: dict, shift, obstacles: list[Obstacle], place_points: list[tuple[float, float]]
) -> tuple[list[tuple[float, float]], list[list[tuple[int, float]]]]:
    """Buduje graf pieszy z prawdziwych ulic, chodników i ścieżek OSM (bez odcinków wchodzących w budynki)."""
    raw_nodes = [shift(tuple(p)) for p in ctx["walk_nodes"]]
    inside_bldg = [any(point_in_polygon(p, o.polygon) for o in obstacles) for p in raw_nodes]

    # Filtrujemy krawędzie OSM: zostawiamy tylko przejścia poza obrysami 149 budynków.
    raw_adj: dict[int, list[tuple[int, float]]] = {}
    valid_edges: list[tuple[int, int]] = []
    for u, v in ctx["walk_edges"]:
        if inside_bldg[u] or inside_bldg[v]:
            continue
        pu, pv = raw_nodes[u], raw_nodes[v]
        if segment_blocked(pu, pv, obstacles):
            continue
        d = math.dist(pu, pv)
        raw_adj.setdefault(u, []).append((v, d))
        raw_adj.setdefault(v, []).append((u, d))
        valid_edges.append((u, v))

    # Największa spójna składowa sieci chodników i ulic kampusu.
    visited: set[int] = set()
    best_comp: set[int] = set()
    for nid in raw_adj:
        if nid in visited:
            continue
        comp: set[int] = set()
        stack = [nid]
        visited.add(nid)
        while stack:
            cur = stack.pop()
            comp.add(cur)
            for nxt, _ in raw_adj[cur]:
                if nxt not in visited:
                    visited.add(nxt)
                    stack.append(nxt)
        if len(comp) > len(best_comp):
            best_comp = comp

    # Węzły 0..len(place_points)-1 to punkty STYK; potem węzły głównej sieci pieszej OSM.
    nodes: list[tuple[float, float]] = list(place_points)
    remap: dict[int, int] = {}
    for nid in sorted(best_comp):
        remap[nid] = len(nodes)
        nodes.append(raw_nodes[nid])

    adj: list[list[tuple[int, float]]] = [[] for _ in nodes]
    main_edges: list[tuple[int, int]] = []
    for u, v in valid_edges:
        if u in remap and v in remap:
            ru, rv = remap[u], remap[v]
            d = math.dist(nodes[ru], nodes[rv])
            adj[ru].append((rv, d))
            adj[rv].append((ru, d))
            main_edges.append((ru, rv))

    def _project_to_edge(
        p: tuple[float, float], a: tuple[float, float], b: tuple[float, float]
    ) -> tuple[float, float]:
        dx, dy = b[0] - a[0], b[1] - a[1]
        l2 = dx * dx + dy * dy
        if l2 == 0:
            return a
        t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
        return (a[0] + t * dx, a[1] + t * dy)

    # Przypinamy każde z 33 wejść do najbliższego niezasłoniętego punktu na chodniku/ulicy OSM.
    for pidx, pt in enumerate(place_points):
        cands: list[tuple[float, tuple[float, float], int, int]] = []
        for ru, rv in main_edges:
            proj = _project_to_edge(pt, nodes[ru], nodes[rv])
            cands.append((math.dist(pt, proj), proj, ru, rv))
        cands.sort(key=lambda item: item[0])
        attached = False
        for dist_p, proj, ru, rv in cands[:60]:
            if any(point_in_polygon(proj, o.polygon) for o in obstacles):
                continue
            if segment_blocked(pt, proj, obstacles):
                continue
            if math.dist(proj, nodes[ru]) < 0.5:
                d = math.dist(pt, nodes[ru])
                adj[pidx].append((ru, d))
                adj[ru].append((pidx, d))
            elif math.dist(proj, nodes[rv]) < 0.5:
                d = math.dist(pt, nodes[rv])
                adj[pidx].append((rv, d))
                adj[rv].append((pidx, d))
            else:
                if segment_blocked(proj, nodes[ru], obstacles) or segment_blocked(proj, nodes[rv], obstacles):
                    continue
                sidx = len(nodes)
                nodes.append(proj)
                adj.append([])
                du = math.dist(proj, nodes[ru])
                dv = math.dist(proj, nodes[rv])
                adj[pidx].append((sidx, dist_p))
                adj[sidx].append((pidx, dist_p))
                adj[sidx].append((ru, du))
                adj[ru].append((sidx, du))
                adj[sidx].append((rv, dv))
                adj[rv].append((sidx, dv))
            attached = True
            break
        assert attached, f"Nie udało się przypiąć punktu #{pidx} do sieci ulic OSM"

    # Bezpośrednie krótkie połączenia między sąsiednimi wejściami (np. ksero i wydzial w tym samym holu AEiI).
    for i in range(len(place_points)):
        for j in range(i + 1, len(place_points)):
            d = math.dist(place_points[i], place_points[j])
            if d < 1.0:
                adj[i].append((j, d))
                adj[j].append((i, d))

    return nodes, adj


def _simplify_path(
    pts: list[tuple[float, float]], eps: float, obstacles: list[Obstacle]
) -> list[tuple[float, float]]:
    """Usuwa prawie współliniowe punkty pośrednie z trasy OSM, pilnując by nie weszła w budynek."""
    if len(pts) <= 2:
        return pts
    out = [pts[0]]
    i = 0
    while i < len(pts) - 1:
        j = len(pts) - 1
        while j > i + 1:
            # Sprawdzamy czy wszystkie punkty pośrednie leżą w pasie <= eps od odcinka i..j.
            a, b = pts[i], pts[j]
            dx, dy = b[0] - a[0], b[1] - a[1]
            l2 = dx * dx + dy * dy
            max_err = 0.0
            for k in range(i + 1, j):
                t = (
                    max(0.0, min(1.0, ((pts[k][0] - a[0]) * dx + (pts[k][1] - a[1]) * dy) / l2))
                    if l2
                    else 0.0
                )
                err = math.dist(pts[k], (a[0] + t * dx, a[1] + t * dy))
                if err > max_err:
                    max_err = err
                    if max_err > eps:
                        break
            if max_err <= eps and not segment_blocked(a, b, obstacles):
                break
            j -= 1
        out.append(pts[j])
        i = j
    return out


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
        if b["id"] not in EXCLUDED
    ]
    ctx = json.loads(CONTEXT.read_text(encoding="utf-8"))
    raw_boundary = [tuple(p) for p in ctx["boundary"]]
    xs = [x for b in converted for x, _ in b["polygon"]] + [x for x, _ in raw_boundary]
    ys = [y for b in converted for _, y in b["polygon"]] + [y for _, y in raw_boundary]
    ox, oy = min(xs) - MARGIN_M, min(ys) - MARGIN_M
    width, height = max(xs) - ox + MARGIN_M, max(ys) - oy + MARGIN_M

    def shift(p: tuple[float, float]) -> tuple[float, float]:
        return (p[0] - ox, p[1] - oy)

    boundary = [shift(p) for p in raw_boundary]

    for b in converted:
        b["polygon"] = [shift(p) for p in b["polygon"]]
        b["holes"] = [[shift(p) for p in hole] for hole in b["holes"]]
        for e in b["entrances"]:
            e["door"] = [shift(p) for p in e["door"]]
            e["point"] = outward_point(tuple(e["door"]), b["polygon"], NODE_OFFSET_M)
    free_parts = attach_heights(converted, shift)

    # Pełny kampus: dodajemy wszystkie pozostałe bryły GUGiK LoD1 wewnątrz granicy Politechniki (bez nazw).
    base_buildings = list(converted)
    base_entrances = [e["point"] for b in base_buildings for e in b["entrances"] if not e["courtyard"]]

    def _dist_edge(pt: tuple[float, float], a: tuple[float, float], b: tuple[float, float]) -> float:
        dx, dy = b[0] - a[0], b[1] - a[1]
        l2 = dx * dx + dy * dy
        t = max(0.0, min(1.0, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / l2)) if l2 else 0.0
        return math.dist(pt, (a[0] + t * dx, a[1] + t * dy))

    def _near_base_entrance(poly: list[tuple[float, float]]) -> bool:
        return any(
            point_in_polygon(pt, poly)
            or any(_dist_edge(pt, poly[i], poly[(i + 1) % len(poly)]) < 4.0 for i in range(len(poly)))
            for pt in base_entrances
        )

    extra_gugik = []
    for part in free_parts:
        poly = part["polygon"]
        c = _centroid(poly)
        if not point_in_polygon(c, boundary) or abs(signed_area(poly)) < 25.0:
            continue
        if any(
            point_in_polygon(c, b["polygon"]) or overlap_share(poly, b["polygon"]) >= 0.1
            for b in base_buildings
        ):
            continue
        if _near_base_entrance(poly):
            continue
        extra_gugik.append(part)
    extra_gugik.sort(key=lambda p: (p["polygon"][0][0], p["polygon"][0][1]))
    for idx, part in enumerate(extra_gugik, start=1):
        converted.append(
            {
                "id": f"G{idx:03d}",
                "polygon": part["polygon"],
                "holes": [],
                "entrances": [],
                "parts": [part],
                "height_m": part["height_m"],
                "max_height_m": part["height_m"],
                "height_source": "gugik",
                "context_only": True,
            }
        )

    # Uzupełnienie budynkami OSM spoza prostokąta GUGiK (np. Mała Hala Areny), bez zgadywania wysokości.
    extra_osm = []
    for raw_poly in ctx.get("osm_buildings", []):
        poly = [shift(tuple(p)) for p in raw_poly]
        c = _centroid(poly)
        if not point_in_polygon(c, boundary) or abs(signed_area(poly)) < 80.0:
            continue
        if any(
            point_in_polygon(c, b["polygon"]) or overlap_share(poly, b["polygon"]) >= 0.1 for b in converted
        ):
            continue
        if _near_base_entrance(poly):
            continue
        extra_osm.append(poly)
    extra_osm.sort(key=lambda p: (p[0][0], p[0][1]))
    for idx, poly in enumerate(extra_osm, start=1):
        converted.append(
            {
                "id": f"O{idx:03d}",
                "polygon": poly,
                "holes": [],
                "entrances": [],
                "parts": [],
                "height_m": None,
                "max_height_m": None,
                "height_source": None,
                "context_only": True,
            }
        )

    by_id = {b["id"]: b for b in converted}
    # Dziedziniec (``holes``) jest dostępny tylko przez budynek, więc dla tras budynek to pełna przeszkoda.
    obstacles = [Obstacle.of(b["polygon"]) for b in converted]

    pins: dict[str, dict] = {}
    for pin in PINS:
        if "osm_node" in pin:
            point = shift(from_lat_lon(pin["lat"], pin["lon"]))
            # Obiekt spoza mapy Igora: musi stać na zewnątrz budynków i w granicach mapy.
            assert 0 <= point[0] <= width and 0 <= point[1] <= height, pin["id"]
        else:
            building = by_id[pin["building_id"]]
            entrance = next(e for e in building["entrances"] if e["id"] == pin["entrance_id"])
            assert not entrance["courtyard"], pin["entrance_id"]
            point = entrance["point"]
        assert not any(point_in_polygon(point, o.polygon) for o in obstacles), pin["id"]
        pins[pin["id"]] = {**pin, "point": point}

    # Pozostałe nazwane budynki kampusu jako wybieralne miejsca (wszystkie 30 budynków z nazwą).
    pinned_buildings = {pin["building_id"] for pin in pins.values() if pin.get("building_id")}
    for b in converted:
        bid = b["id"]
        name = NAMES.get(bid)
        if not name or bid in pinned_buildings:
            continue
        ext_entrances = [e for e in b["entrances"] if not e["courtyard"]]
        entrance = next(
            (e for e in ext_entrances if not any(point_in_polygon(e["point"], o.polygon) for o in obstacles)),
            None,
        )
        if entrance is not None:
            point = entrance["point"]
            entrance_id = entrance["id"]
        else:
            point = fallback_building_point(b, obstacles)
            entrance_id = None
        assert not any(point_in_polygon(point, o.polygon) for o in obstacles), bid
        addr = ADDRESSES.get(bid)
        desc = f"{name}, {addr}. Punkt przed wejściem." if addr else f"{name}. Punkt przed budynkiem."
        pins[bid.lower()] = {
            "id": bid.lower(),
            "label": name,
            "description": desc,
            "building_id": bid,
            "entrance_id": entrance_id,
            "point": point,
        }

    place_ids = list(pins)
    place_points = [pins[pid]["point"] for pid in place_ids]
    nodes, adjacency = _build_street_graph(ctx, shift, obstacles, place_points)

    routes = []
    for i, j in combinations(range(len(place_ids)), 2):
        found = astar(nodes, adjacency, i, j)
        if found is None:  # nieosiągalne = brak krawędzi, nigdy linia prosta
            continue
        _, path_idx = found
        raw_path = [nodes[k] for k in path_idx]
        clean_path = _simplify_path(raw_path, 0.4, obstacles)
        meters = sum(math.dist(a, b) for a, b in zip(clean_path, clean_path[1:], strict=False))
        meters_rounded = round(meters)
        routes.append(
            {
                "from_place_id": place_ids[i],
                "to_place_id": place_ids[j],
                "meters": meters_rounded,
                "travel_minutes": max(1, round(meters_rounded / WALK_M_PER_MIN)),
                "path": [r1(p) for p in clean_path],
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
            "places": "Punkty: wejścia z mapy Igora albo obiekty z OpenStreetMap (osm_node).",
            "heights": (
                "Wysokości: GUGiK, Modele 3D budynków LoD1 (BDOT10k, dachy ze skanowania laserowego); "
                "height_m = dach - grunt, średnia ważona powierzchnią brył."
            ),
            "routes": "A* po sieci ulic, chodników i ścieżek OpenStreetMap (scripts/campus_map.py).",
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
            "m_per_deg_lat": M_PER_DEG_LAT,
            "m_per_deg_lon": round(M_PER_DEG_LON, 1),
        },
        "excluded": [{"id": bid, "reason": reason} for bid, reason in EXCLUDED.items()],
        "terrain": {
            "boundary": [r1(p) for p in boundary],
            "parks": [[r1(shift(tuple(p))) for p in poly] for poly in ctx["parks"]],
            "pitches": [[r1(shift(tuple(p))) for p in poly] for poly in ctx["pitches"]],
            "water_polys": [[r1(shift(tuple(p))) for p in poly] for poly in ctx["water_polys"]],
            "water_lines": [[r1(shift(tuple(p))) for p in line] for line in ctx["water_lines"]],
            "roads_major": [[r1(shift(tuple(p))) for p in line] for line in ctx["roads_major"]],
            "roads_minor": [[r1(shift(tuple(p))) for p in line] for line in ctx["roads_minor"]],
            "street_labels": [
                {"name": lbl["name"], "a": r1(shift(tuple(lbl["a"]))), "b": r1(shift(tuple(lbl["b"])))}
                for lbl in ctx.get("street_labels", [])
            ],
        },
        "buildings": [
            {
                "id": b["id"],
                "name": NAMES.get(b["id"]),
                "address": ADDRESSES.get(b["id"]),
                "height_m": b["height_m"],
                "max_height_m": b["max_height_m"],
                "height_source": b["height_source"],
                "parts": [
                    {"polygon": [r1(p) for p in part["polygon"]], "height_m": part["height_m"]}
                    for part in b["parts"]
                ],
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
                "description": pin["description"],
                "building_id": pin.get("building_id"),
                "entrance_id": pin.get("entrance_id"),
                "osm_node": pin.get("osm_node"),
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
