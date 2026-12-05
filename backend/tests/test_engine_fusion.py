"""Silnik: podział delty na przypisania, okno potrzeby i ponowna walidacja przed rezerwacją (§7)."""

from dataclasses import replace

from app.engine.cluster import builder_for, evaluate
from app.engine.constraints import ReasonCode
from app.engine.fusion import need_window, revalidate, split_delta
from app.engine.graph import CampusGraph
from app.engine.model import Reservation
from tests.engine_fixtures import (
    BATTERY,
    EDGES,
    HANDOVER,
    NOW_A,
    NOW_B,
    PANTS,
    PLAN_ALONG,
    PLAN_TOGETHER,
    POCKET,
    PRINT,
    at,
    world,
)


def bundle(plan, needs, w=None):
    w = w or world()
    builder = builder_for(plan, CampusGraph(EDGES))
    return evaluate(plan, needs, w, builder).option, builder, w


def test_along_shares_sum_to_bundle_delta():
    needs = [PRINT, BATTERY, HANDOVER]
    option, builder, w = bundle(PLAN_ALONG, needs)
    shares = split_delta(PLAN_ALONG, needs, w, option, builder)
    assert sum(shares.values()) == option.delta_minutes == 6
    assert shares == {"handover_01": 2, "print_01": 2, "battery_01": 2}


def test_together_shares_follow_sequential_windows():
    option, builder, w = bundle(PLAN_TOGETHER, [PANTS, POCKET])
    assert split_delta(PLAN_TOGETHER, [PANTS, POCKET], w, option, builder) == {"pants_01": 10, "pocket_01": 5}


def test_need_window_spans_service_and_handover():
    option, _, _ = bundle(PLAN_ALONG, [PRINT, BATTERY, HANDOVER])
    assert need_window(option, "handover_01") == (at("10:15"), at("10:39"))
    together, _, _ = bundle(PLAN_TOGETHER, [PANTS, POCKET])
    assert need_window(together, "pocket_01") == (at("18:55"), at("19:00"))


def reservation(need_id, plan, start, end, minutes):
    return Reservation(f"r_{need_id}", plan.id, need_id, f"a_{need_id}", at(start), at(end), minutes)


def check(plan, need, w, now, start, end, minutes):
    return revalidate(plan, need, w, now, start_at=at(start), end_at=at(end), extra_minutes=minutes)


def test_revalidate_accepts_a_still_valid_assignment():
    assert check(PLAN_TOGETHER, PANTS, world(), NOW_B, "18:45", "18:55", 10) is None


def test_revalidate_rejects_after_ttl():
    violation = check(PLAN_TOGETHER, PANTS, world(), at("17:45"), "18:45", "18:55", 10)
    assert violation.code is ReasonCode.PLAN_EXPIRED


def test_revalidate_rejects_need_reserved_elsewhere():
    w = world(
        reservations=(reservation("pants_01", replace(PLAN_TOGETHER, id="inny"), "18:45", "18:55", 10),)
    )
    assert check(PLAN_TOGETHER, PANTS, w, NOW_B, "18:45", "18:55", 10).code is ReasonCode.NEED_RESERVED


def test_revalidate_counts_budget_of_whole_plan():
    w = world(reservations=(reservation("print_01", PLAN_ALONG, "10:20", "10:39", 6),))
    assert check(PLAN_ALONG, BATTERY, w, NOW_A, "10:26", "10:35", 2) is None  # 6 + 2 = 8
    tight = replace(PLAN_ALONG, extra_budget_minutes=7)
    assert check(tight, BATTERY, w, NOW_A, "10:26", "10:35", 2).code is ReasonCode.OVER_BUDGET


def test_revalidate_rejects_overlapping_together_window():
    w = world(reservations=(reservation("hem_01", PLAN_TOGETHER, "18:45", "18:55", 10),))
    assert check(PLAN_TOGETHER, PANTS, w, NOW_B, "18:45", "18:55", 10).code is ReasonCode.TIME_WINDOW
