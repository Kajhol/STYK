"""Piesze trasy po mapie kampusu: graf widoczności + A* (czyste funkcje, bez bazy i HTTP).

Używa tego skrypt offline ``scripts/campus_map.py``. Silnik w czasie działania nadal liczy Dijkstrą
po gotowych krawędziach (``app/engine/graph.py``), więc tu nic nie jest wołane per żądanie.

Model (README mapy Igora):

- Budynek to przeszkoda: odcinek trasy nie może przechodzić przez jego wnętrze.
- Węzły grafu to wierzchołki obrysów odsunięte lekko na zewnątrz, plus punkty startu i celu.
- Krawędź łączy dwa węzły, jeśli odcinek między nimi nie wchodzi do żadnego budynku.
  Na takim grafie najkrótsza ścieżka jest najkrótszą trasą „naokoło budynków” (bez skrótów przez nie).
- A* z heurystyką odległości w linii prostej (dopuszczalna, więc wynik jest optymalny w grafie).
"""

from __future__ import annotations

import heapq
import math
from collections.abc import Sequence
from dataclasses import dataclass

Point = tuple[float, float]
Polygon = Sequence[Point]

# Co ile metrów sprawdzamy, czy odcinek nie wchodzi do budynku (poza testem przecięć krawędzi).
_SAMPLE_STEP = 1.0


def signed_area(poly: Polygon) -> float:
    return sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(poly, [*poly[1:], poly[0]], strict=True)) / 2


def point_in_polygon(p: Point, poly: Polygon) -> bool:
    """Ray casting; punkt na brzegu może wyjść w obie strony, dlatego węzły trzymamy z dala od brzegu."""
    x, y = p
    inside = False
    for (x1, y1), (x2, y2) in zip(poly, [*poly[1:], poly[0]], strict=True):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def _orient(a: Point, b: Point, c: Point) -> float:
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def segments_cross(a: Point, b: Point, c: Point, d: Point) -> bool:
    """Właściwe przecięcie (odcinki przechodzą przez siebie, nie tylko się dotykają)."""
    d1, d2 = _orient(c, d, a), _orient(c, d, b)
    d3, d4 = _orient(a, b, c), _orient(a, b, d)
    return d1 * d2 < 0 and d3 * d4 < 0


@dataclass(frozen=True, slots=True)
class Obstacle:
    polygon: tuple[Point, ...]
    bbox: tuple[float, float, float, float]

    @classmethod
    def of(cls, polygon: Polygon) -> Obstacle:
        xs = [p[0] for p in polygon]
        ys = [p[1] for p in polygon]
        return cls(tuple(polygon), (min(xs), min(ys), max(xs), max(ys)))


def segment_blocked(a: Point, b: Point, obstacles: Sequence[Obstacle]) -> bool:
    """Czy odcinek a-b wchodzi do wnętrza któregoś budynku."""
    lo_x, hi_x = min(a[0], b[0]), max(a[0], b[0])
    lo_y, hi_y = min(a[1], b[1]), max(a[1], b[1])
    samples: list[Point] | None = None
    for obstacle in obstacles:
        x0, y0, x1, y1 = obstacle.bbox
        if hi_x < x0 or lo_x > x1 or hi_y < y0 or lo_y > y1:
            continue
        poly = obstacle.polygon
        if any(segments_cross(a, b, p, q) for p, q in zip(poly, [*poly[1:], poly[0]], strict=True)):
            return True
        # Odcinek przez dwa wierzchołki (bez właściwego przecięcia) też może iść środkiem budynku.
        if samples is None:
            length = math.dist(a, b)
            steps = max(1, int(length / _SAMPLE_STEP))
            samples = [
                (a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps) for i in range(1, steps)
            ]
        if any(x0 <= s[0] <= x1 and y0 <= s[1] <= y1 and point_in_polygon(s, poly) for s in samples):
            return True
    return False


def offset_vertices(poly: Polygon, distance: float) -> list[Point]:
    """Wierzchołki obrysu odsunięte na zewnątrz (wzdłuż sumy normalnych sąsiednich krawędzi)."""
    ccw = signed_area(poly) > 0  # oś y w dół: dodatnie pole = zgodnie z ruchem wskazówek na ekranie
    out: list[Point] = []
    n = len(poly)
    for i in range(n):
        prev, cur, nxt = poly[i - 1], poly[i], poly[(i + 1) % n]
        normals = []
        for p, q in ((prev, cur), (cur, nxt)):
            dx, dy = q[0] - p[0], q[1] - p[1]
            norm = math.hypot(dx, dy) or 1.0
            # Normalna zewnętrzna zależy od kierunku obiegu.
            normals.append((dy / norm, -dx / norm) if ccw else (-dy / norm, dx / norm))
        nx, ny = normals[0][0] + normals[1][0], normals[0][1] + normals[1][1]
        length = math.hypot(nx, ny)
        if length < 1e-9:
            continue
        # Miter: punkt w odległości ``distance`` od obu ścian; przy ostrych kątach ograniczamy wydłużenie.
        scale = distance * min(2 / (length * length), 3 / length)
        out.append((cur[0] + nx * scale, cur[1] + ny * scale))
    return out


def outward_point(segment: tuple[Point, Point], poly: Polygon, distance: float) -> Point:
    """Punkt tuż przed drzwiami: środek odcinka drzwi przesunięty prostopadle na zewnątrz budynku."""
    (x1, y1), (x2, y2) = segment
    mx, my = (x1 + x2) / 2, (y1 + y2) / 2
    dx, dy = x2 - x1, y2 - y1
    norm = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / norm, dx / norm
    a = (mx + nx * distance, my + ny * distance)
    b = (mx - nx * distance, my - ny * distance)
    return b if point_in_polygon(a, poly) else a


def nearest_outline_point(poly: Polygon, target: Point) -> tuple[Point, Point]:
    """Najbliższy punkt obrysu do ``target`` i krawędź, na której leży (budynek bez znanego wejścia)."""
    best: tuple[float, Point, tuple[Point, Point]] | None = None
    for p, q in zip(poly, [*poly[1:], poly[0]], strict=True):
        dx, dy = q[0] - p[0], q[1] - p[1]
        length2 = dx * dx + dy * dy or 1.0
        u = max(0.0, min(1.0, ((target[0] - p[0]) * dx + (target[1] - p[1]) * dy) / length2))
        point = (p[0] + u * dx, p[1] + u * dy)
        d = math.dist(point, target)
        if best is None or d < best[0]:
            best = (d, point, (p, q))
    assert best is not None
    return best[1], best[2]


def visibility_graph(nodes: Sequence[Point], obstacles: Sequence[Obstacle]) -> list[list[tuple[int, float]]]:
    """Lista sąsiedztwa: i -> [(j, metry)] dla par węzłów, które „widzą się” bez wchodzenia w budynek."""
    adjacency: list[list[tuple[int, float]]] = [[] for _ in nodes]
    for i in range(len(nodes)):
        for j in range(i + 1, len(nodes)):
            if not segment_blocked(nodes[i], nodes[j], obstacles):
                d = math.dist(nodes[i], nodes[j])
                adjacency[i].append((j, d))
                adjacency[j].append((i, d))
    return adjacency


def astar(
    nodes: Sequence[Point], adjacency: Sequence[Sequence[tuple[int, float]]], start: int, goal: int
) -> tuple[float, list[int]] | None:
    """Najkrótsza ścieżka (metry, indeksy węzłów) albo ``None``, gdy celu nie da się osiągnąć."""
    best = {start: 0.0}
    previous: dict[int, int] = {}
    queue = [(math.dist(nodes[start], nodes[goal]), 0.0, start)]
    while queue:
        _, cost, node = heapq.heappop(queue)
        if node == goal:
            path = [goal]
            while path[-1] != start:
                path.append(previous[path[-1]])
            return cost, path[::-1]
        if cost > best[node]:
            continue
        for neighbour, d in adjacency[node]:
            candidate = cost + d
            if candidate < best.get(neighbour, math.inf):
                best[neighbour] = candidate
                previous[neighbour] = node
                heapq.heappush(
                    queue, (candidate + math.dist(nodes[neighbour], nodes[goal]), candidate, neighbour)
                )
    return None
