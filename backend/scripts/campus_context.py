"""Wyciąga kontekst terenu kampusu Politechniki Śląskiej z wycinka OpenStreetMap (offline).

    curl -sS -o /tmp/campus_polsl.osm "https://api.openstreetmap.org/api/0.6/map?bbox=18.6710,50.2835,18.6930,50.2962"
    cd backend && python scripts/campus_context.py /tmp/campus_polsl.osm

Zapisuje ``data/campus/campus_context.json`` w tym samym lokalnym układzie metrów co ``heights_gugik.json``
(50.290 N, 18.676 E; y na południe):
- granicę kampusu Politechniki Śląskiej (obszar z mapy zespołu),
- Park Bolesława Chrobrego, zieleń i boiska sportowe,
- rzekę Kłodnicę,
- główne ulice kampusu i ścieżki parkowe,
- brakujące obrysy budynków z OSM w granicy kampusu poza zasięgiem ``heights_gugik.json`` (np. Mała Hala).

Źródło danych: © OpenStreetMap contributors (ODbL). Bez zewnętrznych bibliotek (czysty Python).
"""

from __future__ import annotations

import json
import math
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app.campus.routing import point_in_polygon, signed_area  # noqa: E402

OUTPUT = BACKEND / "data" / "campus" / "campus_context.json"

ORIGIN_LAT, ORIGIN_LON = 50.290, 18.676
M_PER_DEG_LAT = 110540.0
M_PER_DEG_LON = 111320.0 * math.cos(math.radians(ORIGIN_LAT))

# Granica całego kampusu Politechniki Śląskiej w lokalnym układzie metrów (x na wschód, y na południe):
# Wrocławska/Częstochowska -> południowy brzeg Kłodnicy (Zimnej Wody) -> kwartał Konarskiego (DTŚ 902)
# -> wzdłuż Kłodnicy (Park Chrobrego) -> Tafla i PreZero Arena -> Kujawska -> Pszczyńska -> Łużycka.
CAMPUS_BOUNDARY_LOCAL: list[tuple[float, float]] = [
    (-281.6, -347.2),
    (-201.6, -457.2),
    (-111.6, -467.2),
    (-61.6, -372.2),
    (88.4, -337.2),
    (203.4, -337.2),
    (243.4, -447.2),
    (273.4, -542.2),
    (373.4, -542.2),
    (498.4, -477.2),
    (558.4, -357.2),
    (538.4, -262.2),
    (468.4, -177.2),
    (428.4, -117.2),
    (488.4, 2.8),
    (618.4, 112.8),
    (788.4, 177.8),
    (968.4, 237.8),
    (888.4, 447.8),
    (803.4, 617.8),
    (453.4, 472.8),
    (353.4, 582.8),
    (168.4, 582.8),
    (63.4, 507.8),
    (-11.6, 397.8),
    (-6.6, 322.8),
    (-161.6, 192.8),
    (-141.6, 132.8),
    (-216.6, -7.2),
    (-271.6, -212.2),
]


# Główne ulice kampusu, dla których generujemy bardzo drobne etykiety na mapie (z OSM).
LABELED_STREETS: dict[str, str] = {
    "Akademicka": "ul. Akademicka",
    "Kujawska": "ul. Kujawska",
    "Kaszubska": "ul. Kaszubska",
    "Stefana Banacha": "ul. S. Banacha",
    "Stanisława Konarskiego": "ul. Konarskiego",
    "Łużycka": "ul. Łużycka",
    "Pszczyńska": "ul. Pszczyńska",
    "Zimnej Wody": "ul. Zimnej Wody",
    "Częstochowska": "ul. Częstochowska",
    "Wrocławska": "ul. Wrocławska",
}

WALK_HIGHWAYS = {
    "primary",
    "secondary",
    "tertiary",
    "unclassified",
    "residential",
    "living_street",
    "pedestrian",
    "service",
    "footway",
    "path",
    "cycleway",
    "steps",
    "track",
}


def to_local(lat: float, lon: float) -> tuple[float, float]:
    return ((lon - ORIGIN_LON) * M_PER_DEG_LON, -(lat - ORIGIN_LAT) * M_PER_DEG_LAT)


def _perp_dist(p: tuple[float, float], a: tuple[float, float], b: tuple[float, float]) -> float:
    dx, dy = b[0] - a[0], b[1] - a[1]
    l2 = dx * dx + dy * dy
    if l2 == 0:
        return math.dist(p, a)
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
    return math.dist(p, (a[0] + t * dx, a[1] + t * dy))


def simplify(pts: list[tuple[float, float]], eps: float) -> list[tuple[float, float]]:
    """Uproszczenie Douglasa-Peuckera dla zwartej geometrii podkładu."""
    if len(pts) <= 2:
        return pts
    best_i, best_d = 0, -1.0
    a, b = pts[0], pts[-1]
    for i in range(1, len(pts) - 1):
        d = _perp_dist(pts[i], a, b)
        if d > best_d:
            best_i, best_d = i, d
    if best_d > eps:
        left = simplify(pts[: best_i + 1], eps)
        right = simplify(pts[best_i:], eps)
        return left[:-1] + right
    return [a, b]


def simplify_ring(ring: list[tuple[float, float]], eps: float) -> list[tuple[float, float]]:
    if len(ring) <= 4:
        return ring
    closed = simplify([*ring, ring[0]], eps)
    out = closed[:-1] if len(closed) > 3 else ring
    return out if len(out) >= 3 else ring


def r1(pts: list[tuple[float, float]]) -> list[list[float]]:
    return [[round(x, 1), round(y, 1)] for x, y in pts]


def _near_boundary(pts: list[tuple[float, float]], margin: float = 35.0) -> bool:
    bx = [p[0] for p in CAMPUS_BOUNDARY_LOCAL]
    by = [p[1] for p in CAMPUS_BOUNDARY_LOCAL]
    x0, x1, y0, y1 = min(bx) - margin, max(bx) + margin, min(by) - margin, max(by) + margin
    if not any(x0 <= x <= x1 and y0 <= y <= y1 for x, y in pts):
        return False
    return any(point_in_polygon(p, CAMPUS_BOUNDARY_LOCAL) for p in pts)


def _clip_line_to_bbox(
    pts: list[tuple[float, float]], x0: float, y0: float, x1: float, y1: float
) -> list[list[tuple[float, float]]]:
    """Zwraca spójne fragmenty linii łamanej leżące w prostokącie kampusu (z 1 punktem zapasu na krawędzi)."""
    inside = [x0 <= x <= x1 and y0 <= y <= y1 for x, y in pts]
    segs: list[list[tuple[float, float]]] = []
    cur: list[tuple[float, float]] = []
    for i, p in enumerate(pts):
        keep = inside[i] or (i > 0 and inside[i - 1]) or (i + 1 < len(pts) and inside[i + 1])
        if keep:
            cur.append(p)
        else:
            if len(cur) >= 2:
                segs.append(cur)
            cur = []
    if len(cur) >= 2:
        segs.append(cur)
    return segs


def extract(osm_path: Path) -> dict:
    root = ET.parse(osm_path).getroot()
    nodes = {n.get("id"): to_local(float(n.get("lat")), float(n.get("lon"))) for n in root.iter("node")}

    bx = [p[0] for p in CAMPUS_BOUNDARY_LOCAL]
    by = [p[1] for p in CAMPUS_BOUNDARY_LOCAL]
    x0, x1, y0, y1 = min(bx) - 30.0, max(bx) + 30.0, min(by) - 30.0, max(by) + 30.0

    parks: list[list[list[float]]] = []
    pitches: list[list[list[float]]] = []
    water_polys: list[list[list[float]]] = []
    water_lines: list[list[list[float]]] = []
    roads_major: list[list[list[float]]] = []
    roads_minor: list[list[list[float]]] = []
    osm_buildings: list[list[list[float]]] = []
    street_segments: dict[str, list[tuple[tuple[float, float], tuple[float, float]]]] = {}
    walk_idx: dict[str, int] = {}
    walk_nodes: list[list[float]] = []
    walk_edges_set: set[tuple[int, int]] = set()

    def walk_id(nid: str) -> int:
        if nid not in walk_idx:
            walk_idx[nid] = len(walk_nodes)
            p = nodes[nid]
            walk_nodes.append([round(p[0], 1), round(p[1], 1)])
        return walk_idx[nid]

    for way in root.iter("way"):
        tags = {t.get("k"): t.get("v") for t in way.iter("tag")}
        refs = [nd.get("ref") for nd in way.iter("nd") if nd.get("ref") in nodes]
        if len(refs) < 2:
            continue
        pts = [nodes[r] for r in refs]
        is_closed = refs[0] == refs[-1] and len(pts) >= 4

        if is_closed and (tags.get("natural") == "water" or tags.get("waterway") == "riverbank"):
            ring = pts[:-1]
            if any(x0 <= x <= x1 and y0 <= y <= y1 for x, y in ring) and abs(signed_area(ring)) >= 80:
                water_polys.append(r1(simplify_ring(ring, 1.5)))
            continue

        if tags.get("waterway") in ("river", "canal"):
            for seg in _clip_line_to_bbox(pts, x0, y0, x1, y1):
                water_lines.append(r1(simplify(seg, 2.0)))
            continue

        # Sieć piesza OSM (ulice + chodniki + ścieżki w granicach prostokąta kampusu, bez DTŚ/prywatnych).
        hw = tags.get("highway")
        if (
            hw in WALK_HIGHWAYS
            and tags.get("foot") != "no"
            and tags.get("access") != "private"
            and any(x0 <= p[0] <= x1 and y0 <= p[1] <= y1 for p in pts)
        ):
            for r_a, r_b in zip(refs, refs[1:], strict=False):
                pa, pb = nodes[r_a], nodes[r_b]
                if not (
                    (x0 <= pa[0] <= x1 and y0 <= pa[1] <= y1) or (x0 <= pb[0] <= x1 and y0 <= pb[1] <= y1)
                ):
                    continue
                ia, ib = walk_id(r_a), walk_id(r_b)
                if ia != ib:
                    walk_edges_set.add((min(ia, ib), max(ia, ib)))

        if not _near_boundary(pts):
            continue

        if is_closed and (
            tags.get("leisure") == "park"
            or tags.get("landuse") in ("grass", "meadow", "recreation_ground", "forest")
            or tags.get("natural") == "wood"
        ):
            ring = pts[:-1]
            if abs(signed_area(ring)) >= 180:
                parks.append(r1(simplify_ring(ring, 2.0)))
        elif is_closed and tags.get("leisure") == "pitch":
            ring = pts[:-1]
            if abs(signed_area(ring)) >= 60:
                pitches.append(r1(simplify_ring(ring, 1.0)))
        elif hw:
            if hw in (
                "primary",
                "secondary",
                "tertiary",
                "unclassified",
                "residential",
                "living_street",
                "pedestrian",
            ):
                name = tags.get("name")
                for seg in _clip_line_to_bbox(pts, x0, y0, x1, y1):
                    simp = simplify(seg, 1.5)
                    roads_major.append(r1(simp))
                    if name in LABELED_STREETS:
                        for sa, sb in zip(simp, simp[1:], strict=False):
                            mid = ((sa[0] + sb[0]) / 2, (sa[1] + sb[1]) / 2)
                            if point_in_polygon(mid, CAMPUS_BOUNDARY_LOCAL) or (
                                x0 + 25 <= mid[0] <= x1 - 25 and y0 + 25 <= mid[1] <= y1 - 25
                            ):
                                street_segments.setdefault(name, []).append((sa, sb))
            elif hw in ("service", "footway", "path", "cycleway"):
                # Ścieżki i dojazdy tylko wewnątrz granicy kampusu (bez osiedli na zewnątrz).
                if sum(1 for p in pts if point_in_polygon(p, CAMPUS_BOUNDARY_LOCAL)) >= max(1, len(pts) // 2):
                    roads_minor.append(r1(simplify(pts, 2.0)))
        elif is_closed and "building" in tags:
            ring = pts[:-1]
            cx = sum(p[0] for p in ring) / len(ring)
            cy = sum(p[1] for p in ring) / len(ring)
            if point_in_polygon((cx, cy), CAMPUS_BOUNDARY_LOCAL) and abs(signed_area(ring)) >= 50:
                osm_buildings.append(r1(simplify_ring(ring, 0.8)))

    # Wybieramy po 1–2 najbardziej czytelne, najdłuższe odcinki dla każdej nazwanej ulicy kampusu.
    street_labels: list[dict] = []
    for raw_name, label in LABELED_STREETS.items():
        segs = street_segments.get(raw_name, [])
        if not segs:
            continue
        segs.sort(key=lambda ab: math.dist(ab[0], ab[1]), reverse=True)
        picked: list[tuple[tuple[float, float], tuple[float, float]]] = []
        want = 2 if raw_name in ("Akademicka", "Kujawska") else 1
        for sa, sb in segs:
            if math.dist(sa, sb) < 18.0:
                continue
            mid = ((sa[0] + sb[0]) / 2, (sa[1] + sb[1]) / 2)
            if any(math.dist(mid, ((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2)) < 260.0 for pa, pb in picked):
                continue
            picked.append((sa, sb))
            if len(picked) >= want:
                break
        if not picked:
            picked = [segs[0]]
        for sa, sb in picked:
            street_labels.append(
                {
                    "name": label,
                    "a": [round(sa[0], 1), round(sa[1], 1)],
                    "b": [round(sb[0], 1), round(sb[1], 1)],
                }
            )

    return {
        "source": (
            "Teren, rzeka Kłodnica, Park Chrobrego, drogi i brakujące obrysy budynków: "
            "© OpenStreetMap contributors (ODbL)."
        ),
        "frame": "lokalny układ metrów jak w scripts/campus_map.py (50.290 N, 18.676 E; y na południe)",
        "boundary": r1(CAMPUS_BOUNDARY_LOCAL),
        "parks": parks,
        "pitches": pitches,
        "water_polys": water_polys,
        "water_lines": water_lines,
        "roads_major": roads_major,
        "roads_minor": roads_minor,
        "street_labels": street_labels,
        "walk_nodes": walk_nodes,
        "walk_edges": [list(e) for e in sorted(walk_edges_set)],
        "osm_buildings": osm_buildings,
    }


def main() -> None:
    osm_path = Path(sys.argv[1])
    data = extract(osm_path)
    OUTPUT.write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n"
    )
    size_kb = OUTPUT.stat().st_size / 1024
    print(
        f"Zapisano {OUTPUT.relative_to(BACKEND)} ({size_kb:.1f} KB): "
        f"{len(data['parks'])} parków, {len(data['pitches'])} boisk, "
        f"{len(data['water_polys'])}/{len(data['water_lines'])} wody, "
        f"{len(data['roads_major'])}/{len(data['roads_minor'])} dróg, "
        f"{len(data['osm_buildings'])} budynków OSM"
    )


if __name__ == "__main__":
    main()
