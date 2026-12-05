"""Wysokości budynków kampusu z modeli 3D GUGiK (LoD1, CityGML), uruchamiane offline.

    cd backend
    curl -o 2466_gml.zip "https://integracja.gugik.gov.pl/Budynki3D/pobierz.php?plik=powiaty/lod1/2466_gml.zip"
    # rozpakuj, potem:
    python scripts/campus_heights.py ŚCIEŻKA/Modele_3D     # zapisuje data/campus/heights_gugik.json

Źródło: GUGiK, „Modele 3D budynków” LoD1 dla Gliwic (powiat 2466), opracowane z BDOT10k, dachy z lotniczego
skanowania laserowego. Dane bezpłatne do dowolnego wykorzystania. Plik GML nie trafia do repo (159 MB),
zapisujemy tylko bryły z okolicy kampusu: obrys przy gruncie i wysokość ``dach - grunt``.

Współrzędne GML są w PUWG 1992 (EPSG:2180, odwzorowanie Gaussa-Krügera na GRS80). Przeliczamy je na stopnie,
a potem na ten sam lokalny układ metrów co kalibracja mapy (``scripts/campus_map.py``).
"""

from __future__ import annotations

import json
import math
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
OUTPUT = BACKEND / "data" / "campus" / "heights_gugik.json"

GML = "{http://www.opengis.net/gml}"
BLDG = "{http://www.opengis.net/citygml/building/2.0}"
GEN = "{http://www.opengis.net/citygml/generics/2.0}"

# Obszar mapy Igora w stopniach (prostokąt mapy z scripts/campus_map.py plus ok. 30 m zapasu).
LAT_MIN, LAT_MAX = 50.2846, 50.2955
LON_MIN, LON_MAX = 18.6717, 18.6899

# Lokalny układ metrów jak w scripts/campus_map.py (x na wschód, y na południe).
ORIGIN_LAT, ORIGIN_LON = 50.290, 18.676
M_PER_DEG_LAT = 110540
M_PER_DEG_LON = 111320 * math.cos(math.radians(ORIGIN_LAT))

# EPSG:2180: GRS80, południk 19°E, skala 0,9993, przesunięcia 500 km / -5300 km.
_A = 6378137.0
_F = 1 / 298.257222101
_E2 = _F * (2 - _F)
_K0 = 0.9993
_LON0 = math.radians(19.0)
_FE, _FN = 500000.0, -5300000.0


def puwg92_to_lat_lon(easting: float, northing: float) -> tuple[float, float]:
    """Odwrotne odwzorowanie Gaussa-Krügera (szereg Krügera), dokładność poniżej milimetra na kampusie."""
    n = _F / (2 - _F)
    big_a = _A / (1 + n) * (1 + n**2 / 4 + n**4 / 64)
    beta = (
        n / 2 - 2 * n**2 / 3 + 37 * n**3 / 96,
        n**2 / 48 + n**3 / 15,
        17 * n**3 / 480,
    )
    delta = (
        2 * n - 2 * n**2 / 3 - 2 * n**3,
        7 * n**2 / 3 - 8 * n**3 / 5,
        56 * n**3 / 15,
    )
    xi = (northing - _FN) / (_K0 * big_a)
    eta = (easting - _FE) / (_K0 * big_a)
    xi_p = xi - sum(b * math.sin(2 * j * xi) * math.cosh(2 * j * eta) for j, b in enumerate(beta, 1))
    eta_p = eta - sum(b * math.cos(2 * j * xi) * math.sinh(2 * j * eta) for j, b in enumerate(beta, 1))
    chi = math.asin(math.sin(xi_p) / math.cosh(eta_p))
    lat = chi + sum(d * math.sin(2 * j * chi) for j, d in enumerate(delta, 1))
    lon = _LON0 + math.atan2(math.sinh(eta_p), math.cos(xi_p))
    return math.degrees(lat), math.degrees(lon)


def to_local(lat: float, lon: float) -> tuple[float, float]:
    return ((lon - ORIGIN_LON) * M_PER_DEG_LON, -(lat - ORIGIN_LAT) * M_PER_DEG_LAT)


def _pos_list(text: str) -> list[tuple[float, float, float]]:
    v = [float(t) for t in text.split()]
    return [(v[i], v[i + 1], v[i + 2]) for i in range(0, len(v), 3)]


def _near_campus(easting: float, northing: float) -> bool:
    lat, lon = puwg92_to_lat_lon(easting, northing)
    return LAT_MIN <= lat <= LAT_MAX and LON_MIN <= lon <= LON_MAX


def read_buildings(gml_file: Path) -> list[dict]:
    out = []
    for _, el in ET.iterparse(gml_file, events=("end",)):
        if el.tag != f"{BLDG}Building":
            continue
        rings = [_pos_list(p.text) for p in el.iter(f"{GML}posList") if p.text]
        el.clear()
        points = [p for ring in rings for p in ring]
        if not points:
            continue
        ground = min(z for _, _, z in points)
        roof = max(z for _, _, z in points)
        # Obrys przy gruncie: ściana dolna bryły (wszystkie wierzchołki na wysokości gruntu).
        base = next((r for r in rings if all(abs(z - ground) < 0.01 for _, _, z in r)), None)
        if base is None or not _near_campus(base[0][0], base[0][1]):
            continue
        footprint = [to_local(*puwg92_to_lat_lon(e, n)) for e, n, _ in base[:-1]]
        out.append(
            {
                "footprint": [[round(x, 1), round(y, 1)] for x, y in footprint],
                "height_m": round(roof - ground, 1),
                "ground_m": round(ground, 1),
            }
        )
    return out


def main() -> None:
    folder = Path(sys.argv[1])
    parts: list[dict] = []
    for gml_file in sorted(folder.glob("*.gml")):
        parts.extend(read_buildings(gml_file))
    parts.sort(key=lambda p: (p["footprint"][0][0], p["footprint"][0][1]))
    data = {
        "source": (
            "GUGiK, Modele 3D budynków LoD1, Gliwice (powiat 2466), na podstawie BDOT10k; "
            "dachy z lotniczego skanowania laserowego. Dane bezpłatne do dowolnego wykorzystania."
        ),
        "frame": "lokalny układ metrów jak w scripts/campus_map.py (50.290 N, 18.676 E; y na południe)",
        "height": "dach - grunt z bryły LoD1 (m); ground_m to wysokość gruntu n.p.m. (Kronsztadt 86)",
        "parts": parts,
    }
    OUTPUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"Zapisano {OUTPUT.relative_to(BACKEND)}: {len(parts)} brył z okolicy kampusu")


if __name__ == "__main__":
    main()
