"""Seed demo i endpointy odczytu dają dokładnie to, co obiecuje contract/fixtures (§9, T13)."""

import json
from pathlib import Path

import pytest

from app import config
from tests.conftest import as_user

CONTRACT = Path(__file__).resolve().parents[2] / "contract" / "fixtures"


def contract(name: str) -> dict:
    return json.loads((CONTRACT / name).read_text(encoding="utf-8"))


def without(data, keys: set[str]):
    """Kopia bez pól tekstowych, które silnik formułuje sam (wyjaśnienia, powody)."""
    if isinstance(data, dict):
        return {k: without(v, keys) for k, v in data.items() if k not in keys}
    if isinstance(data, list):
        return [without(item, keys) for item in data]
    return data


def test_reset_reports_counts_from_the_database(demo):
    assert demo.post("/api/demo/reset").json() == contract("demo-reset.json")


def test_reset_only_in_demo_mode(client, monkeypatch):
    monkeypatch.setattr(config, "DEMO_MODE", False)
    response = client.post("/api/demo/reset")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "FORBIDDEN"


def test_empty_database_is_seeded_on_start(client):
    assert len(client.get("/api/demo/users").json()["users"]) == 6


@pytest.mark.parametrize(
    ("url", "fixture"),
    [
        ("/api/demo/users", "demo-users.json"),
        ("/api/places", "places.json"),
        ("/api/presets", "presets.json"),
    ],
)
def test_public_reads_match_contract(demo, url, fixture):
    response = demo.get(url)
    assert response.status_code == 200
    assert response.json() == contract(fixture)


def test_plan_along_matches_contract(demo):
    response = demo.get("/api/plans/along_01", headers=as_user("u_julia"))
    assert response.json() == contract("plan-along_01.json")


def test_plan_together_matches_contract_except_publication_time(demo):
    # Seed publikuje oba plany w chwili T (reset), żeby demo nie zawierało planu „z przyszłości”.
    plan = demo.get("/api/plans/together_01", headers=as_user("u_julia")).json()["plan"]
    assert plan["created_at"] == "2026-12-06T10:00:00+01:00"
    assert without(plan, {"created_at"}) == without(contract("plan-together_01.json")["plan"], {"created_at"})


@pytest.mark.parametrize(
    ("url", "host", "fixture"),
    [
        ("/api/plans/along_01/matches", "u_tomek", "matches-along_01-budget8.json"),
        ("/api/plans/along_01/matches?extra_budget_minutes=4", "u_tomek", "matches-along_01-budget4.json"),
        ("/api/plans/together_01/matches", "u_ola", "matches-together_01-limit15.json"),
        (
            "/api/plans/together_01/matches?extra_budget_minutes=10",
            "u_ola",
            "matches-together_01-limit10.json",
        ),
    ],
)
def test_plan_matches_are_computed_live_and_match_contract(demo, url, host, fixture):
    response = demo.get(url, headers=as_user(host))
    assert response.status_code == 200
    texts = {"explanation", "reason"}
    assert without(response.json(), texts) == without(contract(fixture), texts)


def test_need_matches_match_contract(demo):
    body = demo.get("/api/needs/pants_01/matches", headers=as_user("u_julia")).json()
    expected = contract("need-matches-pants_01.json")
    ignore = {"explanation", "created_at"}
    assert without(body, ignore) == without(expected, ignore)


def test_need_without_matching_plan_waits_instead_of_fake_match(demo):
    body = demo.get("/api/needs/need_lutownica/matches", headers=as_user("u_kasia")).json()
    assert body["plans"] == []
    assert body["need"] == contract("need-matches-waiting.json")["need"]


def test_seed_is_relative_to_reset_time_so_demo_does_not_expire(client, monkeypatch):
    monkeypatch.setattr(config, "NOW_OVERRIDE", "2027-03-01T08:30:45+01:00")
    assert client.post("/api/demo/reset").json()["reset_at"] == "2027-03-01T08:30:00+01:00"
    plan = client.get("/api/plans/along_01", headers=as_user("u_tomek")).json()["plan"]
    assert (plan["start_at"], plan["accept_until"]) == (
        "2027-03-01T08:45:00+01:00",
        "2027-03-01T08:45:00+01:00",
    )
    best = client.get("/api/plans/along_01/matches", headers=as_user("u_tomek")).json()["best"]
    assert best["delta_minutes"] == 6


def test_t13_works_without_llm_key_maps_or_payments(demo, monkeypatch):
    monkeypatch.setattr(config, "ANTHROPIC_API_KEY", "")
    assert demo.get("/api/meta").json()["llm_enabled"] is False
    places = demo.get("/api/places").json()
    assert places["schematic"] is True  # punkty i trasy z pliku w repo, bez zewnętrznego API map
    best = demo.get("/api/plans/along_01/matches", headers=as_user("u_tomek")).json()["best"]
    assert (best["delta_minutes"], best["proposed_minutes"]) == (6, 18)  # trasa 12 min po ulicach + 6


def test_demo_clock_advances_time_for_ttl_and_resets_with_demo_reset(demo, monkeypatch):
    shifted = demo.post("/api/demo/clock", json={"delta_minutes": 16})
    assert shifted.status_code == 200
    assert shifted.json()["offset_minutes"] == 16
    assert shifted.json()["now"] == "2026-12-06T10:16:00+01:00"
    assert demo.get("/api/plans/along_01", headers=as_user("u_tomek")).json()["plan"]["status"] == (
        "CLOSED_TO_JOIN"
    )

    reset_clock = demo.post("/api/demo/clock", json={"reset": True})
    assert reset_clock.status_code == 200 and reset_clock.json()["offset_minutes"] == 0
    assert demo.get("/api/plans/along_01", headers=as_user("u_tomek")).json()["plan"]["status"] == "OPEN"

    demo.post("/api/demo/clock", json={"delta_minutes": 16})
    demo.post("/api/demo/reset")
    assert demo.get("/api/plans/along_01", headers=as_user("u_tomek")).json()["plan"]["status"] == "OPEN"

    monkeypatch.setattr(config, "DEMO_MODE", False)
    assert demo.post("/api/demo/clock", json={"delta_minutes": 5}).status_code == 403


def test_showcase_seed_populates_all_tabs_while_keeping_scenarios_a_and_b_intact(demo, monkeypatch):
    res = demo.post("/api/demo/showcase")
    assert res.status_code == 200
    body = res.json()
    assert body["seed"] == "showcase"
    assert body["plans_open"] >= 6
    assert body["projects_open"] >= 7

    # Scenariusz A i B nadal liczą dokładnie takie same najlepsze dopasowanie.
    best_a = demo.get("/api/plans/along_01/matches", headers=as_user("u_tomek")).json()["best"]
    assert best_a["need_ids"] == ["battery_01", "handover_01", "print_01"]
    assert best_a["delta_minutes"] == 6

    best_b = demo.get("/api/plans/together_01/matches", headers=as_user("u_ola")).json()["best"]
    assert best_b["delta_minutes"] == 15

    assignments = demo.get("/api/assignments", headers=as_user("u_tomek")).json()["assignments"]
    statuses = {item["status"] for item in assignments}
    assert {"PARTIALLY_ACCEPTED", "CONFIRMED", "COMPLETED", "DECLINED"} <= statuses

    # Każda zakładka Fuzji konta domyślnego (Tomek) ma kilka kart, a każde konto ma choć jedną fuzję.
    tabs = {
        "pending": {"PROPOSED", "PARTIALLY_ACCEPTED"},
        "confirmed": {"CONFIRMED"},
        "done": {"COMPLETED"},
        "closed": {"DECLINED", "CANCELLED", "EXPIRED"},
    }
    for tab, group in tabs.items():
        assert sum(item["status"] in group for item in assignments) >= 3, tab
    for user in ("u_julia", "u_adam", "u_michal", "u_kasia", "u_ola"):
        assert demo.get("/api/assignments", headers=as_user(user)).json()["assignments"], user
    mine = [
        view
        for view in demo.get("/api/projects", headers=as_user("u_tomek")).json()["projects"]
        if view["project"]["owner"]["id"] == "u_tomek"
    ]
    assert mine and mine[0]["requests"]

    follow_ups = demo.get("/api/follow-ups", headers=as_user("u_tomek")).json()
    assert any(item["roles_swapped"] is True for item in follow_ups["suggestions"])

    monkeypatch.setattr(config, "DEMO_MODE", False)
    assert demo.post("/api/demo/showcase").status_code == 403
