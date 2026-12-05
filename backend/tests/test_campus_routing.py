"""Geometria i A* dla mapy kampusu (app/campus/routing.py)."""

import math

from app.campus.routing import (
    Obstacle,
    astar,
    nearest_outline_point,
    offset_vertices,
    outward_point,
    point_in_polygon,
    segment_blocked,
    segments_cross,
    visibility_graph,
)

SQUARE = [(0.0, 0.0), (10.0, 0.0), (10.0, 10.0), (0.0, 10.0)]


def test_point_in_polygon_and_proper_crossing():
    assert point_in_polygon((5, 5), SQUARE)
    assert not point_in_polygon((15, 5), SQUARE)
    assert segments_cross((-1, 5), (11, 5), (0, 0), (0, 10))
    assert not segments_cross((-1, 0), (11, 0), (0, 0), (10, 0))  # wspólny odcinek to nie przecięcie


def test_segment_through_building_is_blocked_even_via_two_corners():
    square = [Obstacle.of(SQUARE)]
    assert segment_blocked((-5, 5), (15, 5), square)
    assert segment_blocked((0, 0), (10, 10), square)  # przekątna przez wierzchołki, bez „przecięcia”
    assert not segment_blocked((-5, -1), (15, -1), square)


def test_offset_corners_are_outside_and_close():
    corners = offset_vertices(SQUARE, 1.5)
    assert len(corners) == 4
    for corner, original in zip(corners, SQUARE, strict=True):
        assert not point_in_polygon(corner, SQUARE)
        assert abs(math.dist(corner, original) - 1.5 * math.sqrt(2)) < 1e-9  # 1,5 m od obu ścian


def test_astar_goes_around_the_building_not_through_it():
    obstacles = [Obstacle.of(SQUARE)]
    start, goal = (-5.0, 5.0), (15.0, 5.0)
    nodes = [start, goal, *offset_vertices(SQUARE, 1.0)]
    found = astar(nodes, visibility_graph(nodes, obstacles), 0, 1)
    assert found is not None
    meters, path = found
    assert meters > 20  # linia prosta (20 m) przechodzi przez budynek, więc trasa jest dłuższa
    assert path[0] == 0 and path[-1] == 1 and len(path) == 4  # dwa narożniki po jednej stronie
    points = [nodes[i] for i in path]
    assert not any(segment_blocked(a, b, obstacles) for a, b in zip(points, points[1:], strict=False))


def test_astar_returns_none_when_goal_is_walled_in():
    ring = [Obstacle.of([(-20, -20), (20, -20), (20, -19), (-20, -19)])]
    start, goal = (0.0, 0.0), (0.0, -30.0)
    nodes = [start, goal]
    # Bez węzłów naokoło ściany nie ma przejścia: wynik to brak trasy, nie linia prosta.
    assert astar(nodes, visibility_graph(nodes, ring), 0, 1) is None


def test_door_point_is_outside_and_unknown_entrance_uses_nearest_wall():
    door = ((10.0, 4.0), (10.0, 6.0))
    point = outward_point(door, SQUARE, 1.5)
    assert point == (11.5, 5.0)
    nearest, edge = nearest_outline_point(SQUARE, (5.0, -8.0))
    assert nearest == (5.0, 0.0) and edge == ((0.0, 0.0), (10.0, 0.0))
