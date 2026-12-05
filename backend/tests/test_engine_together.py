"""Fusion Together: sekwencyjne okna po bazowej czynności, T05 i T06 (FUSION_Concept §4.2, §9B, §12)."""

import json
from dataclasses import replace
from pathlib import Path

from app.clock import parse_iso
from app.engine.cluster import builder_for, evaluate, find_matches
from app.engine.constraints import ReasonCode
from app.engine.graph import CampusGraph
from app.engine.model import Capability, CapabilityType, Reservation, StepKind
from app.engine.together import build_together_option
from tests.engine_fixtures import EDGES, NOW_B, PANTS, PLAN_TOGETHER, POCKET, at, world

CONTRACT = Path(__file__).resolve().parents[2] / "contract" / "fixtures"
NEEDS_B = [PANTS, POCKET]


def matches(plan=PLAN_TOGETHER, needs=NEEDS_B, w=None, now=NOW_B, **kwargs):
    return find_matches(plan, needs, w or world(), now, builder_for(plan, CampusGraph(EDGES)), **kwargs)


def contract(name: str) -> dict:
    return json.loads((CONTRACT / name).read_text(encoding="utf-8"))


def assert_option_matches_contract(option, expected: dict) -> None:
    assert list(option.need_ids) == expected["need_ids"]
    assert (option.baseline_minutes, option.proposed_minutes, option.delta_minutes) == (
        expected["baseline_minutes"],
        expected["proposed_minutes"],
        expected["delta_minutes"],
    )
    assert (option.start_at, option.end_at) == (
        parse_iso(expected["start_at"]),
        parse_iso(expected["end_at"]),
    )
    assert [
        (s.kind.value, s.place_id, s.start_at, s.end_at, s.label, list(s.need_ids)) for s in option.steps
    ] == [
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


# --- T05: 10 + 5 = 15 min, sekwencyjne niekolidujące okna; limit 10 wyklucza paczkę dwóch -------


def test_t05_limit_15_julia_then_adam_matches_contract():
    result = matches()
    assert_option_matches_contract(result.best, contract("matches-together_01-limit15.json")["best"])
    assert result.best.delta_minutes == 10 + 5
    assert result.rejected == ()


def test_t05_windows_are_sequential_and_never_overlap():
    extra = [s for s in matches().best.steps if s.kind is StepKind.EXTRA]
    assert [(s.start_at, s.end_at) for s in extra] == [(at("18:45"), at("18:55")), (at("18:55"), at("19:00"))]
    assert all(a.end_at <= b.start_at for a, b in zip(extra, extra[1:], strict=False))
    assert extra[0].start_at == PLAN_TOGETHER.base_end_at  # dopiero po bazowej czynności Oli


def test_t05_limit_10_only_julia_and_adam_gets_clear_reason():
    result = matches(budget_minutes=10)
    expected = contract("matches-together_01-limit10.json")
    assert_option_matches_contract(result.best, expected["best"])
    assert [(r.need.id, r.violation.code.value) for r in result.rejected] == [
        (r["need"]["id"], r["code"]) for r in expected["rejected"]
    ]
    reason = result.rejected[0].violation.reason
    assert "18:55" in reason
    assert (result.searched.candidates, result.searched.subsets) == (1, 1)


def test_t05_bundle_of_two_is_excluded_at_limit_10():
    evaluation = evaluate(PLAN_TOGETHER, NEEDS_B, world(), build_together_option, budget_minutes=10)
    assert evaluation.option.delta_minutes == 15
    assert [v.code for v in evaluation.violations] == [ReasonCode.OVER_BUDGET]


def test_t05_slider_15_10_15_without_changing_plan():
    assert len(matches(budget_minutes=15).best.need_ids) == 2
    assert len(matches(budget_minutes=10).best.need_ids) == 1
    assert len(matches(budget_minutes=15).best.need_ids) == 2
    assert PLAN_TOGETHER.extra_budget_minutes == 15


def test_adam_alone_counts_host_waiting_honestly():
    option, violations = build_together_option(PLAN_TOGETHER, [POCKET], world())
    assert violations == ()
    assert (option.proposed_minutes, option.delta_minutes, option.end_at) == (60, 15, at("19:00"))
    assert "Ola czeka 10 min" in option.explanation
    alternatives = {o.need_ids: o.delta_minutes for o in matches().alternatives}
    assert alternatives == {("pants_01",): 10, ("pocket_01",): 15}


def test_order_follows_who_can_start_first_not_the_id():
    early = replace(POCKET, id="a_pocket", earliest_at=at("18:45"))  # ID przed pants_01, ale ten sam start
    late = replace(PANTS, earliest_at=at("18:50"))
    option, _ = build_together_option(PLAN_TOGETHER, [late, early], world())
    assert [s.need_ids for s in option.steps if s.kind is StepKind.EXTRA] == [("a_pocket",), ("pants_01",)]
    assert option.delta_minutes == 5 + 10


# --- T06: brak sprzętu/umiejętności, niezgodne warunki lub brak wspólnego czasu → brak propozycji ---


def test_t06_missing_equipment_gives_no_proposal():
    no_machine = replace(PLAN_TOGETHER, capabilities=(Capability("szycie_podstawy", CapabilityType.SKILL),))
    result = matches(plan=no_machine)
    assert result.best is None and result.alternatives == ()
    assert {r.violation.code for r in result.rejected} == {ReasonCode.TAG_MISMATCH}


def test_t06_no_common_time_gives_no_proposal():
    after_window = replace(PANTS, earliest_at=at("19:10"), deadline_at=at("19:40"))
    during_base_only = replace(POCKET, earliest_at=at("18:00"), deadline_at=at("18:40"))
    result = matches(needs=[after_window, during_base_only])
    assert result.best is None
    assert {r.violation.code for r in result.rejected} == {ReasonCode.TIME_WINDOW}


def test_t06_window_too_short_for_the_task():
    too_long = replace(POCKET, earliest_at=at("18:57"))  # 5 min od 18:57 nie mieści się do 19:00
    option, violations = build_together_option(PLAN_TOGETHER, [too_long], world())
    assert option is None
    assert violations[0].code is ReasonCode.TIME_WINDOW
    assert "19:02" in violations[0].reason and "19:00" in violations[0].reason


def test_t06_other_mode_or_place_gives_no_proposal():
    along_only = replace(PANTS, allowed_modes=frozenset({"ALONG"}))
    elsewhere = replace(POCKET, service_place_id="kuchnia")
    result = matches(needs=[along_only, elsewhere])
    assert result.best is None
    assert [(r.need.id, r.violation.code) for r in result.rejected] == [
        ("pants_01", ReasonCode.MODE_MISMATCH),
        ("pocket_01", ReasonCode.PLACE_NOT_ALLOWED),
    ]


# --- Potwierdzone rezerwacje i limity planu ------------------------------------------------


def test_confirmed_window_is_respected_and_budget_counts_whole_plan():
    julia = Reservation("r1", "together_01", "pants_01", "a1", at("18:45"), at("18:55"), 10)
    w = world(reservations=(julia,))
    other = replace(POCKET, id="hem_01", earliest_at=at("18:45"))
    option, _ = build_together_option(PLAN_TOGETHER, [other], w)
    extra = [s for s in option.steps if s.kind is StepKind.EXTRA]
    assert (extra[0].start_at, extra[0].end_at) == (
        at("18:55"),
        at("19:00"),
    )  # za oknem Julii, nie równolegle
    assert option.delta_minutes == 5  # 10 min Julii już jest zarezerwowane
    result = matches(needs=[PANTS, POCKET], w=w)
    assert result.best.need_ids == ("pocket_01",)
    assert [(r.need.id, r.violation.code) for r in result.rejected] == [
        ("pants_01", ReasonCode.NEED_RESERVED)
    ]
    assert matches(needs=[POCKET], w=w, budget_minutes=12).best is None  # 10 + 5 > 12 dla całego planu


def test_max_requests_limits_the_bundle():
    # Szerokie terminy, żeby ograniczał tylko limit 2 osób w planie, a nie czas.
    late = {"deadline_at": at("19:30")}
    needs = [replace(PANTS, **late), replace(POCKET, **late)]
    needs.append(replace(POCKET, id="zip_01", requester_id="u_michal", earliest_at=at("18:45"), **late))
    plan = replace(PLAN_TOGETHER, extra_budget_minutes=30)
    result = matches(plan=plan, needs=needs)
    assert len(result.best.need_ids) == 2
    assert [r.violation.code for r in result.rejected] == [ReasonCode.CAPACITY]
