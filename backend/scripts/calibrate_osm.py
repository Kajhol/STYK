"""Kalibracja mapy Igora do metrów: dopasowanie obrysów budynków do OpenStreetMap (jednorazowo).

Board Miro nie ma skali. Liczymy ją, nakładając obrysy Igora na obrysy budynków Politechniki z OSM
(ICP: najbliższe punkty konturów + podobieństwo bez odbicia, z odrzuceniem 25% najgorszych par).
Wynik (skala, obrót, przesunięcie) wpisujemy do ``CALIBRATION`` w ``scripts/campus_map.py``.

    # wycinek OSM wokół kampusu Gliwice (ok. 13 MB), © OpenStreetMap contributors, ODbL
    curl -o campus.osm "https://api.openstreetmap.org/api/0.6/map?bbox=18.664,50.2835,18.688,50.2975"
    python scripts/calibrate_osm.py campus.osm

Bez zewnętrznych bibliotek (czysty Python), więc nic nie dochodzi do requirements.
Wynik z 5.12.2026: 0,9135 m/px, obrót -1,82°, mediana odchyłki konturów 5,1 m.
"""

from __future__ import annotations

import json
import math
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[1] / "data" / "campus" / "campus_nogo.json"
LAT0, LON0 = 50.290, 18.676
CELL = 10.0  # m, siatka do szukania najbliższego punktu


def osm_university_outlines(path: str) -> list[list[tuple[float, float]]]:
    root = ET.parse(path).getroot()
    nodes = {n.get("id"): (float(n.get("lat")), float(n.get("lon"))) for n in root.iter("node")}
    k_lon = 111320 * math.cos(math.radians(LAT0))
    outlines = []
    for way in root.iter("way"):
        tags = {t.get("k"): t.get("v") for t in way.iter("tag")}
        if "building" not in tags:
            continue
        if not (
            tags["building"] in ("university", "dormitory", "college") or "Politechnik" in json.dumps(tags)
        ):
            continue
        refs = [nd.get("ref") for nd in way.iter("nd") if nd.get("ref") in nodes]
        outlines.append([((nodes[r][1] - LON0) * k_lon, -(nodes[r][0] - LAT0) * 110540) for r in refs])
    return outlines


def sample(poly, step=3.0):
    out = []
    for (x1, y1), (x2, y2) in zip(poly, [*poly[1:], poly[0]], strict=True):
        k = max(1, int(math.hypot(x2 - x1, y2 - y1) / step))
        out += [(x1 + (x2 - x1) * i / k, y1 + (y2 - y1) * i / k) for i in range(k)]
    return out


def similarity(src, dst):
    """Najlepsze s, obrót, przesunięcie (2D, bez odbicia) mapujące src na dst."""
    n = len(src)
    mx = sum(p[0] for p in src) / n, sum(p[1] for p in src) / n
    my = sum(p[0] for p in dst) / n, sum(p[1] for p in dst) / n
    a = b = var = 0.0
    for (x, y), (u, v) in zip(src, dst, strict=True):
        x, y, u, v = x - mx[0], y - mx[1], u - my[0], v - my[1]
        a += x * u + y * v
        b += x * v - y * u
        var += x * x + y * y
    th = math.atan2(b, a)
    s = math.hypot(a, b) / var
    c, si = math.cos(th), math.sin(th)
    return s, th, (my[0] - s * (c * mx[0] - si * mx[1]), my[1] - s * (si * mx[0] + c * mx[1]))


def main(osm_path: str) -> None:
    igor = json.loads(SOURCE.read_text(encoding="utf-8"))["buildings"]
    src = [p for b in igor for p in sample(b["polygon"])]
    dst = [p for poly in osm_university_outlines(osm_path) for p in sample(poly)]
    grid: dict[tuple[int, int], list[tuple[float, float]]] = {}
    for p in dst:
        grid.setdefault((int(p[0] // CELL), int(p[1] // CELL)), []).append(p)

    def nearest(p):
        cx, cy = int(p[0] // CELL), int(p[1] // CELL)
        for r in range(1, 40):
            cands = [
                q
                for i in range(cx - r, cx + r + 1)
                for j in range(cy - r, cy + r + 1)
                for q in grid.get((i, j), ())
            ]
            if cands:
                return min(cands, key=lambda q: math.dist(p, q))
        return None

    # Start: skala ~1 m/px, bez obrotu, B21 (Akademicka 2) w okolicy Rektoratu.
    s, th, t = 1.0, 0.0, (-1150.0, -15225.0)
    for trim in (0.5, 0.6, 0.7, 0.7, 0.7, 0.7, 0.75, 0.75, 0.75, 0.75):
        for _ in range(8):
            c, si = math.cos(th), math.sin(th)
            moved = [(s * (c * x - si * y) + t[0], s * (si * x + c * y) + t[1]) for x, y in src]
            pairs = [(p, q, math.dist(m, q)) for p, m in zip(src, moved, strict=True) if (q := nearest(m))]
            pairs.sort(key=lambda pq: pq[2])
            kept = pairs[: int(len(pairs) * trim)]
            s, th, t = similarity([p for p, _, _ in kept], [q for _, q, _ in kept])
        median = pairs[len(pairs) // 2][2]
        print(f"trim {trim:.2f}: {s:.4f} m/px, obrót {math.degrees(th):.2f}°, mediana {median:.1f} m")
    print(
        json.dumps(
            {
                "meters_per_px": round(s, 5),
                "rotation_deg": round(math.degrees(th), 3),
                "translation_m": [round(t[0], 2), round(t[1], 2)],
            }
        )
    )


if __name__ == "__main__":
    main(sys.argv[1])
