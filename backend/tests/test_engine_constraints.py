"""Twarde ograniczenia §4.4: każdy kod przyczyny ma test, plus T01 i T13 (FUSION_Concept §12)."""

from dataclasses import replace
from datetime import UTC, datetime

import pytest

from app.engine.constraints import HIDDEN_CODES, ReasonCode, check_bundle, check_need
from app.engine.model import (
    Block,
    Capability,
    CapabilityType,
    Mode,
    NeedStatus,
    Plan,
    PlanStatus,
    PlanStop,
    Reservation,
)
from tests.engine_fixtures import (
    BATTERY,
    HANDOVER,
    NOW_A,
    NOW_B,
    PANTS,
    PARCEL,
    PLAN_ALONG,
    PLAN_TOGETHER,
    POCKET,
    PRINT,
    at,
    world,
)


def codes(plan, need, now, **kwargs) -> list[ReasonCode]:
    w = kwargs.pop("w", None) or world()
    return [violation.code for violation in check_need(plan, need, w, now, **kwargs).violations]


def primary(plan, need, now, **kwargs) -> ReasonCode | None:
    found = codes(plan, need, now, **kwargs)
    return found[0] if found else None


# --- Scenariusze demo: zgodne potrzeby przechodzą -------------------------------------------


@pytest.mark.parametrize("need", [PRINT, BATTERY, HANDOVER])
def test_scenario_a_needs_on_route_are_candidates(need):
    assert codes(PLAN_ALONG, need, NOW_A) == []


@pytest.mark.parametrize("need", [PANTS, POCKET])
def test_scenario_b_needs_are_candidates_at_limit_15(need):
    assert codes(PLAN_TOGETHER, need, NOW_B) == []


# --- T01: potrzeba sprzed planu pasuje po publikacji; zły tag/tryb/strefa nie daje wyniku ---


def test_t01_need_created_before_plan_matches_after_publication():
    older_need = replace(PRINT, earliest_at=at("08:00"))  # dodana na długo przed planem
    assert check_need(PLAN_ALONG, older_need, world(), NOW_A).ok


def test_t01_wrong_tag_gives_no_result():
    need = replace(BATTERY, required_tags=frozenset({"lutowanie"}))
    check = check_need(PLAN_ALONG, need, world(), NOW_A)
    assert not check.ok
    assert check.primary.code is ReasonCode.TAG_MISMATCH
    assert "lutowanie" in check.primary.reason


def test_t01_wrong_mode_gives_no_result():
    assert primary(PLAN_TOGETHER, replace(PANTS, allowed_modes=frozenset({Mode.ALONG})), NOW_B) == (
        ReasonCode.MODE_MISMATCH
    )


def test_t01_place_outside_route_gives_no_result():
    check = check_need(PLAN_ALONG, PARCEL, world(), NOW_A)
    assert check.primary.code is ReasonCode.PLACE_NOT_ALLOWED
    assert "Punkt odbioru paczek" in check.primary.reason


# --- T13: blokada wyklucza dopasowanie w obie strony, bez ujawniania kto kogo ----------------


@pytest.mark.parametrize(
    "block", [Block("u_tomek", "u_adam"), Block("u_adam", "u_tomek")], ids=["host_blocks", "requester_blocks"]
)
def test_t13_block_excludes_match_in_both_directions(block):
    check = check_need(PLAN_ALONG, BATTERY, world(blocks=(block,)), NOW_A)
    assert check.primary.code is ReasonCode.BLOCKED
    assert check.primary.reason == "Niedostępne."


def test_t13_block_between_other_users_does_not_matter():
    assert codes(PLAN_ALONG, BATTERY, NOW_A, w=world(blocks=(Block("u_kasia", "u_adam"),))) == []


# --- Pozostałe kody przyczyn -------------------------------------------------------------


def test_same_user_is_hidden_not_rejected():
    own_need = replace(BATTERY, requester_id="u_tomek")
    check = check_need(PLAN_ALONG, own_need, world(), NOW_A)
    assert check.primary.code is ReasonCode.SAME_USER
    assert check.hidden


@pytest.mark.parametrize(
    "change",
    [
        {"community_id": "inny_kampus"},
        {"requester_id": "u_obcy"},
        {"requester_id": "u_nieznany"},
        {"status": NeedStatus.CANCELLED},
        {"status": NeedStatus.EXPIRED},
    ],
)
def test_other_community_inactive_or_closed_records_are_not_visible(change):
    check = check_need(PLAN_ALONG, replace(BATTERY, **change), world(), NOW_A)
    assert ReasonCode.NOT_VISIBLE in [v.code for v in check.violations]
    assert check.hidden


def test_inactive_user_is_not_visible():
    users = dict(world().users)
    users["u_adam"] = replace(users["u_adam"], active=False)
    assert primary(PLAN_ALONG, BATTERY, NOW_A, w=world(users=users)) is ReasonCode.NOT_VISIBLE


def test_plan_expired_after_accept_until_and_when_not_open():
    assert primary(PLAN_ALONG, BATTERY, at("10:15")) is ReasonCode.PLAN_EXPIRED
    closed = replace(PLAN_ALONG, status=PlanStatus.CLOSED_TO_JOIN)
    assert primary(closed, BATTERY, NOW_A) is ReasonCode.PLAN_EXPIRED


def test_need_reserved_by_status_or_active_reservation():
    assert (
        primary(PLAN_ALONG, replace(BATTERY, status=NeedStatus.RESERVED), NOW_A) is ReasonCode.NEED_RESERVED
    )
    reservation = Reservation("r1", "inny_plan", "battery_01", "a1", at("09:00"), at("09:10"), 2)
    assert (
        primary(PLAN_ALONG, BATTERY, NOW_A, w=world(reservations=(reservation,))) is ReasonCode.NEED_RESERVED
    )
    released = replace(reservation, status="RELEASED")
    assert codes(PLAN_ALONG, BATTERY, NOW_A, w=world(reservations=(released,))) == []


def test_tag_requirements_map_result_to_equipment():
    # Julia nie musi znać nazwy narzędzia: „naprawa_odziezy” wymaga maszyny do szycia (§3.2).
    without_machine = replace(
        PLAN_TOGETHER, capabilities=(Capability("szycie_podstawy", CapabilityType.SKILL),)
    )
    check = check_need(without_machine, PANTS, world(), NOW_B)
    assert check.primary.code is ReasonCode.TAG_MISMATCH


def test_place_not_public_is_not_allowed():
    need = replace(BATTERY, handover_place_id="pokoj_12")
    plan = replace(PLAN_ALONG, allowed_detour_place_ids=frozenset({"pokoj_12"}))
    assert primary(plan, need, NOW_A) is ReasonCode.PLACE_NOT_ALLOWED


def test_explicitly_allowed_detour_place_is_accepted():
    plan = replace(PLAN_ALONG, allowed_detour_place_ids=frozenset({"paczkomat"}))
    assert codes(plan, PARCEL, NOW_A) == []


def test_together_need_at_other_place_is_not_allowed():
    assert primary(PLAN_TOGETHER, replace(PANTS, service_place_id="kuchnia"), NOW_B) is (
        ReasonCode.PLACE_NOT_ALLOWED
    )


def test_capacity_for_quantity_and_closed_plan():
    assert primary(PLAN_ALONG, replace(BATTERY, quantity=4), NOW_A) is ReasonCode.CAPACITY
    assert primary(replace(PLAN_ALONG, max_requests=0), BATTERY, NOW_A) is ReasonCode.CAPACITY


def test_over_cost_for_requester_and_host_limits():
    assert primary(PLAN_ALONG, replace(BATTERY, estimated_cost_grosz=500, max_cost_grosz=1000), NOW_A) is (
        ReasonCode.OVER_COST  # gospodarz nie wykłada pieniędzy (limit 0)
    )
    host_pays = replace(PLAN_ALONG, max_cost_grosz=2000)
    assert primary(host_pays, replace(BATTERY, estimated_cost_grosz=500, max_cost_grosz=300), NOW_A) is (
        ReasonCode.OVER_COST
    )
    assert codes(host_pays, replace(BATTERY, estimated_cost_grosz=500, max_cost_grosz=500), NOW_A) == []


def test_time_window_when_deadline_passed_or_windows_do_not_overlap():
    assert primary(PLAN_ALONG, replace(BATTERY, deadline_at=at("10:10")), at("10:11")) is not None
    assert ReasonCode.TIME_WINDOW in codes(PLAN_ALONG, replace(BATTERY, deadline_at=at("10:10")), NOW_A)
    late = replace(BATTERY, earliest_at=at("12:00"), deadline_at=at("13:00"))
    assert primary(PLAN_ALONG, late, NOW_A) is ReasonCode.TIME_WINDOW


def test_t05_preview_limit_10_leaves_adam_without_time():
    # Okno kończy się o 18:55, a Adam jest dostępny od 18:55: nie zdąży (§9B).
    check = check_need(PLAN_TOGETHER, POCKET, world(), NOW_B, budget_minutes=10)
    assert check.primary.code is ReasonCode.TIME_WINDOW
    assert "18:55" in check.primary.reason  # godziny w strefie Warszawy, nie UTC
    assert check_need(PLAN_TOGETHER, PANTS, world(), NOW_B, budget_minutes=10).ok


def test_together_extra_window_starts_after_base_activity():
    # Potrzeba tylko w czasie bazowej czynności (18:00–18:30) nie mieści się w oknie po 18:45.
    during = replace(PANTS, earliest_at=at("18:00"), deadline_at=at("18:30"))
    assert primary(PLAN_TOGETHER, during, NOW_B) is ReasonCode.TIME_WINDOW


def test_over_budget_when_service_alone_exceeds_limit():
    check = check_need(PLAN_ALONG, replace(BATTERY, service_minutes=9), world(), NOW_A)
    assert check.primary.code is ReasonCode.OVER_BUDGET
    assert ReasonCode.OVER_BUDGET in codes(PLAN_ALONG, BATTERY, NOW_A, budget_minutes=1)


def test_violations_are_sorted_by_priority_and_blocked_comes_first_for_host():
    need = replace(BATTERY, allowed_modes=frozenset({Mode.TOGETHER}), service_place_id="paczkomat")
    found = codes(PLAN_ALONG, need, NOW_A, w=world(blocks=(Block("u_adam", "u_tomek"),)))
    assert found == [ReasonCode.BLOCKED, ReasonCode.MODE_MISMATCH, ReasonCode.PLACE_NOT_ALLOWED]


def test_hidden_codes_are_not_part_of_public_contract():
    assert {ReasonCode.SAME_USER, ReasonCode.NOT_VISIBLE} == HIDDEN_CODES


# --- check_bundle: limity całego planu ---------------------------------------------------


def test_bundle_of_scenario_a_fits_limits():
    assert check_bundle(PLAN_ALONG, [PRINT, BATTERY, HANDOVER], world(), extra_minutes=6) == ()


def test_bundle_over_budget_including_slider_preview_and_previous_reservations():
    bundle = [PRINT, BATTERY, HANDOVER]
    assert [v.code for v in check_bundle(PLAN_ALONG, bundle, world(), extra_minutes=6, budget_minutes=4)] == [
        ReasonCode.OVER_BUDGET
    ]
    reserved = Reservation("r1", "along_01", "x_01", "a1", at("10:15"), at("10:17"), 3)
    w = world(reservations=(reserved,))
    assert [v.code for v in check_bundle(PLAN_ALONG, [PRINT], w, extra_minutes=6)] == [ReasonCode.OVER_BUDGET]


def test_bundle_capacity_by_max_requests_and_task_quantity():
    four = [PRINT, BATTERY, HANDOVER, replace(BATTERY, id="battery_02")]
    assert ReasonCode.CAPACITY in [v.code for v in check_bundle(PLAN_ALONG, four, world(), extra_minutes=8)]
    small_task = replace(
        PLAN_ALONG, max_requests=5, capabilities=(Capability("odbior", CapabilityType.TASK, quantity=2),)
    )
    found = check_bundle(small_task, [PRINT, BATTERY, HANDOVER], world(), extra_minutes=6)
    assert [v.code for v in found] == [ReasonCode.CAPACITY]


def test_bundle_shared_item_is_used_sequentially_not_consumed():
    # Jedna maszyna do szycia, dwie osoby po kolei: to nie jest przekroczenie ilości (§4.2 Together).
    assert check_bundle(PLAN_TOGETHER, [PANTS, POCKET], world(), extra_minutes=15) == ()


def test_bundle_total_cost_over_host_limit():
    plan = replace(PLAN_ALONG, max_cost_grosz=800)
    bundle = [replace(n, estimated_cost_grosz=500, max_cost_grosz=500) for n in (PRINT, BATTERY)]
    assert [v.code for v in check_bundle(plan, bundle, world(), extra_minutes=4)] == [ReasonCode.OVER_COST]


def test_bundle_rejects_duplicate_need():
    with pytest.raises(ValueError):
        check_bundle(PLAN_ALONG, [PRINT, PRINT], world(), extra_minutes=4)


# --- Model: błędne dane zgłaszamy od razu -------------------------------------------------


def test_model_rejects_naive_datetimes_and_negative_minutes():
    with pytest.raises(ValueError):
        replace(BATTERY, earliest_at=datetime(2026, 12, 6, 10, 0))
    with pytest.raises(ValueError):
        replace(BATTERY, service_minutes=-1)
    with pytest.raises(ValueError):
        replace(PLAN_ALONG, extra_budget_minutes=-5)


def test_together_plan_has_exactly_one_place_and_stops_are_ordered():
    with pytest.raises(ValueError):
        replace(PLAN_TOGETHER, stops=(PlanStop("pracownia", 0), PlanStop("kuchnia", 1)))
    plan = Plan(
        **{
            **{
                f: getattr(PLAN_ALONG, f)
                for f in ("id", "host_id", "community_id", "mode", "action_tag", "title")
            },
            "created_at": datetime(2026, 12, 6, 9, 0, tzinfo=UTC),
            "start_at": datetime(2026, 12, 6, 9, 15, tzinfo=UTC),
            "base_end_at": datetime(2026, 12, 6, 9, 33, tzinfo=UTC),
            "accept_until": datetime(2026, 12, 6, 9, 15, tzinfo=UTC),
            "extra_budget_minutes": 8,
            "max_requests": 3,
            "max_cost_grosz": 0,
            "stops": (PlanStop("wydzial", 2), PlanStop("akademik", 0), PlanStop("ksero", 1)),
        }
    )
    assert plan.place_ids == ("akademik", "ksero", "wydzial")


def test_model_accepts_enum_values_as_strings_from_database():
    plan = replace(PLAN_ALONG, mode="ALONG", status="OPEN")
    need = replace(BATTERY, status="RESERVED", allowed_modes=frozenset({"ALONG"}))
    assert plan.mode is Mode.ALONG
    assert primary(plan, need, NOW_A) is ReasonCode.NEED_RESERVED
    with pytest.raises(ValueError):
        replace(PLAN_TOGETHER, mode="TOGETHER", stops=(PlanStop("pracownia", 0), PlanStop("kuchnia", 1)))
