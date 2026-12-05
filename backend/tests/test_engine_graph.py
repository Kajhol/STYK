"""Graf kampusu: Dijkstra po krawędziach, bez linii prostych (FUSION_Concept §7)."""

from app.engine.graph import CampusGraph
from app.engine.model import Edge
from tests.engine_fixtures import EDGES, PLAN_ALONG


def test_baseline_route_of_scenario_a_is_18_minutes():
    graph = CampusGraph(EDGES)
    assert graph.route_minutes(PLAN_ALONG.place_ids) == 5 + 6 + 7


def test_shortest_time_goes_through_intermediate_points():
    graph = CampusGraph(EDGES)
    path = graph.path("akademik", "wydzial")
    assert path is not None
    assert path.minutes == 18
    assert path.place_ids == ("akademik", "ksero", "sklep", "wydzial")
    assert graph.minutes("paczkomat", "wydzial") == 6 + 7


def test_edges_are_walkable_both_ways():
    graph = CampusGraph(EDGES)
    assert graph.minutes("wydzial", "akademik") == graph.minutes("akademik", "wydzial") == 18


def test_dijkstra_prefers_shorter_detour_over_direct_slow_edge():
    graph = CampusGraph([Edge("a", "b", 20), Edge("a", "c", 4), Edge("c", "b", 5)])
    assert graph.minutes("a", "b") == 9
    assert graph.path("a", "b").place_ids == ("a", "c", "b")


def test_no_straight_line_fallback_for_unconnected_points():
    # Pracownia ma współrzędne x/y w danych, ale nie ma krawędzi: czas jest nieznany, nie zgadujemy.
    graph = CampusGraph(EDGES)
    assert graph.minutes("akademik", "pracownia") is None
    assert graph.path("akademik", "pracownia") is None
    assert graph.route_minutes(["akademik", "pracownia"]) is None
    assert not graph.reachable("akademik", "pracownia")


def test_repeated_point_is_counted_once():
    graph = CampusGraph(EDGES)
    assert graph.route_minutes(["akademik", "ksero", "ksero", "sklep"]) == 11
    assert graph.minutes("ksero", "ksero") == 0


def test_inactive_edges_are_ignored_and_duplicates_take_shorter_time():
    graph = CampusGraph([Edge("a", "b", 3, active=False), Edge("a", "b", 9), Edge("b", "a", 7)])
    assert graph.minutes("a", "b") == 7


def test_equal_paths_are_resolved_deterministically():
    edges = [Edge("s", "x", 1), Edge("s", "y", 1), Edge("x", "t", 1), Edge("y", "t", 1)]
    paths = {CampusGraph(order).path("s", "t").place_ids for order in (edges, list(reversed(edges)))}
    assert paths == {("s", "x", "t")}
