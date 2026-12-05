"""Fusion Along + clustering: T02, T03, T04 (FUSION_Concept §4.2, §4.3, §9A, §12).

Liczby nie są wpisane w silnik: testy porównują wynik obliczeń z kontraktem
(``contract/fixtures``) i sprawdzają, że zmiana danych (krawędzi, czasów) zmienia wynik.
"""

import json
from dataclasses import replace
from datetime import timedelta
from pathlib import Path

import pytest

from app.clock import parse_iso
from app.engine.along import baseline_minutes, build_along_option
from app.engine.cluster import builder_for, evaluate, find_matches
from app.engine.constraints import ReasonCode
from app.engine.graph import CampusGraph
from app.engine.model import Edge, StepKind
from tests.engine_fixtures import (
    BATTERY,
    EDGES,
    HANDOVER,
    MAP_ALONG_STOPS,
    MAP_EDGES,
    NOW_A,
    PARCEL,
    PLAN_ALONG,
    PRINT,
    at,
    world,
)

CONTRACT = Path(__file__).resolve().parents[2] / "contract" / "fixtures"
GRAPH = CampusGraph(EDGES)
NEEDS_A = [PRINT, BATTERY, HANDOVER, PARCEL]

# Kontrakt (i seed) liczą na prawdziwej mapie kampusu; koniec trasy bazowej wynika z grafu.
MAP_GRAPH = CampusGraph(MAP_EDGES)
MAP_BASELINE = MAP_GRAPH.route_minutes([s.place_id for s in MAP_ALONG_STOPS])
PLAN_ALONG_MAP = replace(
    PLAN_ALONG, stops=MAP_ALONG_STOPS, base_end_at=PLAN_ALONG.start_at + timedelta(minutes=MAP_BASELINE)
)


def map_matches(**kwargs):
    return matches(plan=PLAN_ALONG_MAP, graph=MAP_GRAPH, **kwargs)


def matches(plan=PLAN_ALONG, needs=NEEDS_A, w=None, now=NOW_A, graph=GRAPH, **kwargs):
    return find_matches(plan, needs, w or world(), now, builder_for(plan, graph), **kwargs)


def contract(name: str) -> dict:
    return json.loads((CONTRACT / name).read_text(encoding="utf-8"))


def assert_option_matches_contract(option, expected: dict) -> None:
    assert list(option.need_ids) == expected["need_ids"]
    assert option.baseline_minutes == expected["baseline_minutes"]
    assert option.proposed_minutes == expected["proposed_minutes"]
    assert option.delta_minutes == expected["delta_minutes"]
    assert option.estimated is expected["estimated"]
    assert option.start_at == parse_iso(expected["start_at"])
    assert option.end_at == parse_iso(expected["end_at"])
    actual_steps = [
        (s.kind.value, s.place_id, s.start_at, s.end_at, s.label, list(s.need_ids)) for s in option.steps
    ]
    expected_steps = [
        (
            s["kind"],
            s["place_id"],
            parse_iso(s["start_at"]),
            parse_iso(s["end_at"]),
            s["label"],
            s["need_ids"],
        )
        for s in expected["steps"]
    ]
    assert actual_steps == expected_steps


# --- T02: 3 potrzeby, delta 6, limit 8 (mapa: 14 min, schemat: 24 min); zły punkt wykluczony ----


def test_t02_best_bundle_matches_contract_budget_8():
    result = map_matches()
    expected = contract("matches-along_01-budget8.json")
    assert_option_matches_contract(result.best, expected["best"])
    assert result.best.delta_minutes == 6
    assert result.best.proposed_minutes == MAP_BASELINE + 6
    assert result.best.end_at == PLAN_ALONG.start_at + timedelta(minutes=MAP_BASELINE + 6)


def test_t02_schematic_graph_gives_24_minutes():
    # Ten sam algorytm na małym schemacie: trasa 18 min + 6 min dodatku.
    best = matches().best
    assert (best.baseline_minutes, best.proposed_minutes, best.delta_minutes) == (18, 24, 6)
    assert best.end_at == at("10:39")


def test_t02_individual_alternatives_match_contract():
    result = map_matches()
    expected = contract("matches-along_01-budget8.json")["alternatives"]
    assert len(result.alternatives) == len(expected)
    for option, exp in zip(result.alternatives, expected, strict=True):
        assert_option_matches_contract(option, exp)


def test_t02_kasia_outside_route_is_rejected_with_reason():
    result = matches()
    assert [(r.need.id, r.violation.code) for r in result.rejected] == [
        ("parcel_01", ReasonCode.PLACE_NOT_ALLOWED)
    ]
    assert "Punkt odbioru paczek" in result.rejected[0].violation.reason


def test_t02_search_is_reported_honestly():
    result = matches()
    assert (result.searched.candidates, result.searched.subsets) == (3, 7)
    assert result.searched.not_searched_need_ids == ()


# --- T03: limit 4 → 2 potrzeby, koszt liczony dynamicznie, stabilny remis -----------------------


def test_t03_budget_4_gives_two_needs_with_stable_tie_break():
    result = map_matches(budget_minutes=4)
    assert_option_matches_contract(result.best, contract("matches-along_01-budget4.json")["best"])
    assert result.best.need_ids == ("battery_01", "handover_01")  # remis 3 par: wygrywa stabilne ID
    assert result.extra_budget_minutes == 4


def test_t03_slider_8_4_8_returns_to_three_needs_without_changing_plan():
    assert len(matches(budget_minutes=8).best.need_ids) == 3
    assert len(matches(budget_minutes=4).best.need_ids) == 2
    assert len(matches(budget_minutes=8).best.need_ids) == 3
    assert PLAN_ALONG.extra_budget_minutes == 8  # podgląd suwaka niczego nie zapisuje


@pytest.mark.parametrize(
    ("budget", "count", "delta"), [(0, 0, None), (1, 0, None), (2, 1, 2), (3, 1, 2), (5, 2, 4)]
)
def test_t03_cost_is_computed_for_every_budget(budget, count, delta):
    result = matches(budget_minutes=budget)
    if count == 0:
        assert result.best is None  # brak paczki = stan oczekiwania, nie sztuczny match
    else:
        assert len(result.best.need_ids) == count
        assert result.best.delta_minutes == delta


def test_t03_numbers_follow_the_data_not_the_demo():
    # Dłuższa krawędź Ksero–Sklep wydłuża trasę bazową, ale nie deltę: liczymy tylko dodatek.
    slower = CampusGraph([e if e.to_place_id != "sklep" else replace(e, travel_minutes=9) for e in EDGES])
    plan = replace(PLAN_ALONG, base_end_at=at("10:36"))
    best = matches(plan=plan, graph=slower).best
    assert (best.baseline_minutes, best.proposed_minutes, best.delta_minutes) == (21, 27, 6)
    # Dłuższa obsługa jednej potrzeby od razu zmienia deltę.
    longer = replace(PRINT, service_minutes=3)
    assert matches(needs=[longer, BATTERY, HANDOVER]).best.delta_minutes == 7


# --- T04: wspólny punkt raz, obsługa każdej potrzeby osobno; przekazanie po deadline wyklucza ---


def test_t04_shared_point_counted_once_but_each_service_separately():
    second_print = replace(PRINT, id="print_02", requester_id="u_adam")
    option, violations = build_along_option(PLAN_ALONG, [PRINT, second_print], world(), GRAPH)
    assert violations == ()
    assert option.delta_minutes == 4  # 2 + 2 obsługi, trasa bez zmian
    ksero_steps = [s for s in option.steps if s.place_id == "ksero"]
    assert len(ksero_steps) == 1
    assert ksero_steps[0].need_ids == ("print_01", "print_02")
    assert ksero_steps[0].label == "Odbiór dla: Julia, Adam"
    handovers = [s for s in option.steps if s.label.startswith("Przekazanie")]
    assert len(handovers) == 1 and handovers[0].place_id == "wydzial"


def test_t04_handover_after_deadline_excludes_result():
    late = replace(BATTERY, deadline_at=at("10:34"))  # przekazanie na Wydziale najwcześniej 10:35
    option, violations = build_along_option(PLAN_ALONG, [late], world(), GRAPH)
    assert option is None
    assert violations[0].code is ReasonCode.TIME_WINDOW
    assert "10:35" in violations[0].reason and "10:34" in violations[0].reason

    result = matches(needs=[PRINT, late, HANDOVER])
    assert result.best.need_ids == ("handover_01", "print_01")
    assert [(r.need.id, r.violation.code) for r in result.rejected] == [
        ("battery_01", ReasonCode.TIME_WINDOW)
    ]


def test_t04_need_late_in_bundle_but_feasible_alone_stays_an_alternative():
    # Sama bateria zdąży (10:35), ale w paczce z dwiema innymi przekazanie jest o 10:39.
    tight = replace(BATTERY, deadline_at=at("10:36"))
    result = matches(needs=[PRINT, tight, HANDOVER])
    assert "battery_01" not in result.best.need_ids
    assert "battery_01" in [o.need_ids[0] for o in result.alternatives]
    # Jest też w rejected: wykonalna osobno, ale razem z paczką przekazanie byłoby po terminie.
    assert [(r.need.id, r.violation.code) for r in result.rejected] == [
        ("battery_01", ReasonCode.TIME_WINDOW)
    ]
    assert result.rejected[0].violation.reason.startswith("Nie mieści się w paczce razem z pozostałymi")


def test_t03_slider_shows_who_dropped_out_and_why():
    # Limit 4: Julia (print_01) wypada z paczki, ale zostaje jako opcja osobna. Tak jak w kontrakcie.
    result = map_matches(budget_minutes=4)
    expected = contract("matches-along_01-budget4.json")["rejected"]
    assert [(r.need.id, r.violation.code.value) for r in result.rejected] == [
        (r["need"]["id"], r["code"]) for r in expected
    ]
    assert (
        "+6 min" in result.rejected[0].violation.reason
        and "limit to 4 min" in result.rejected[0].violation.reason
    )
    assert "print_01" in [o.need_ids[0] for o in result.alternatives]


# --- Trasa: wstawki, czekanie, kolejność odbiór → przekazanie ------------------------------


def test_allowed_detour_is_inserted_where_it_costs_least():
    plan = replace(PLAN_ALONG, allowed_detour_place_ids=frozenset({"paczkomat"}))
    option, violations = build_along_option(plan, [PARCEL], world(), GRAPH)
    assert violations == ()
    # Ksero → Paczkomat → Sklep i Sklep → Paczkomat → Wydział kosztują tyle samo (+12 min drogi);
    # remis rozstrzyga wcześniejsze miejsce, więc wynik jest powtarzalny. Do tego 2 min obsługi.
    assert [s.place_id for s in option.steps] == ["akademik", "ksero", "paczkomat", "sklep", "wydzial"]
    assert option.delta_minutes == 14
    assert "Punkt odbioru paczek" in option.explanation
    assert matches(plan=plan).best.need_ids == ("battery_01", "handover_01", "print_01")  # 14 > 8
    assert matches(plan=plan, needs=[PARCEL], budget_minutes=14).best.need_ids == ("parcel_01",)
    # Plan przyjmuje najwyżej 3 prośby: przy limicie 14 wygrywają trzy najtańsze, a nie paczka z Kasią.
    assert "parcel_01" not in matches(plan=plan, budget_minutes=14).best.need_ids


def test_host_waits_for_earliest_time_and_waiting_counts_as_extra():
    later = replace(PRINT, earliest_at=at("10:25"))  # gospodarz jest przy ksero o 10:20
    option, _ = build_along_option(PLAN_ALONG, [later], world(), GRAPH)
    service = next(s for s in option.steps if s.place_id == "ksero")
    assert (service.start_at, service.end_at) == (at("10:25"), at("10:27"))
    assert option.delta_minutes == 7


def test_handover_before_service_on_route_adds_a_return_visit():
    reverse = replace(
        HANDOVER, service_place_id="wydzial", handover_place_id="akademik", deadline_at=at("11:30")
    )
    option, violations = build_along_option(PLAN_ALONG, [reverse], world(), GRAPH)
    assert violations == ()
    assert [s.place_id for s in option.steps][-2:] == ["wydzial", "akademik"]
    assert option.delta_minutes == 2 + 18


def test_unreachable_place_gives_place_not_allowed():
    plan = replace(PLAN_ALONG, allowed_detour_place_ids=frozenset({"kuchnia"}))
    option, violations = build_along_option(
        plan, [replace(BATTERY, service_place_id="kuchnia")], world(), GRAPH
    )
    assert option is None
    assert violations[0].code is ReasonCode.PLACE_NOT_ALLOWED


def test_baseline_includes_hosts_own_stop_time():
    plan = replace(
        PLAN_ALONG,
        stops=tuple(
            replace(s, base_service_minutes=3) if s.place_id == "ksero" else s for s in PLAN_ALONG.stops
        ),
    )
    assert baseline_minutes(plan, GRAPH) == 21
    option, _ = build_along_option(plan, [BATTERY], world(), GRAPH)
    assert option.delta_minutes == 2


# --- Clustering: pula, limity planu, ręczny wybór gospodarza -------------------------------


def test_pool_is_capped_at_8_candidates_and_256_subsets():
    many = [replace(HANDOVER, id=f"h_{i:02d}", requester_id="u_michal") for i in range(10)]
    plan = replace(PLAN_ALONG, max_requests=3, extra_budget_minutes=30)
    result = matches(plan=plan, needs=many)
    assert result.searched.candidates == 8
    assert result.searched.subsets == 255
    assert result.searched.not_searched_need_ids == ("h_08", "h_09")
    assert result.best.need_ids == ("h_00", "h_01", "h_02")  # max_requests = 3, stabilne ID


def test_own_need_and_blocked_users_handled_without_leaking():
    own = replace(BATTERY, id="own_01", requester_id="u_tomek")
    result = matches(needs=[*NEEDS_A, own])
    assert "own_01" not in [r.need.id for r in result.rejected]
    assert all("own_01" not in o.need_ids for o in (result.best, *result.alternatives))


def test_expired_plan_rejects_everything():
    result = matches(now=at("10:15"))
    assert result.best is None
    assert {r.violation.code for r in result.rejected} == {ReasonCode.PLAN_EXPIRED}


def test_host_selection_over_budget_is_evaluated_not_hidden():
    evaluation = evaluate(
        PLAN_ALONG, [PRINT, BATTERY, HANDOVER], world(), builder_for(PLAN_ALONG, GRAPH), budget_minutes=4
    )
    assert evaluation.option.delta_minutes == 6
    assert [v.code for v in evaluation.violations] == [ReasonCode.OVER_BUDGET]
    assert not evaluation.ok


def test_bundle_kinds_are_extra_and_base_only():
    assert {s.kind for s in matches().best.steps} == {StepKind.EXTRA}
    assert StepKind.BASE in {s.kind for s in matches(budget_minutes=4).best.steps}


def test_graph_edge_inactive_breaks_route_honestly():
    broken = CampusGraph([*EDGES[:1], replace(EDGES[1], active=False), *EDGES[2:], Edge("x", "y", 1)])
    result = matches(graph=broken)
    assert result.best is None
