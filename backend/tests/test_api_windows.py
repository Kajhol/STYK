"""Okienka (GET /api/windows) i dołączanie z inicjatywy potrzebującego (POST /api/plans/{id}/join).

Scenariusz B (§9, T05) od strony ludzi: Julia i Adam sami proszą o dołączenie do szycia Oli,
Ola przyjmuje, silnik liczy okna sekwencyjnie i koszt krańcowy na aktualnych rezerwacjach.
Zgoda zawsze obustronna: prośba to zgoda potrzebującego, przyjęcie to zgoda gospodarza.
"""

import json
from pathlib import Path

from app import db
from tests.conftest import as_user

TOMEK, JULIA, ADAM, OLA = (as_user(u) for u in ("u_tomek", "u_julia", "u_adam", "u_ola"))
MICHAL, KASIA = as_user("u_michal"), as_user("u_kasia")

PANTS_DRAFT = {"title": "Naprawić spodnie", "capability_tag": "maszyna_do_szycia", "service_minutes": 10}
POCKET_DRAFT = {"title": "Zaszyć kieszeń", "capability_tag": "maszyna_do_szycia", "service_minutes": 5}
WATER_DRAFT = {
    "title": "Kupić wodę",
    "capability_tag": "zakup",
    "service_minutes": 2,
    "service_place_id": "sklep",
    "estimated_cost_grosz": 300,
    "max_cost_grosz": 500,
}


def at(hhmm: str) -> str:
    return f"2026-12-06T{hhmm}:00+01:00"


def windows(client, user, mode):
    response = client.get(f"/api/windows?mode={mode}", headers=user)
    assert response.status_code == 200
    return response.json()


def window(body, plan_id):
    return next(w for w in body["windows"] if w["plan"]["id"] == plan_id)


def mine(body, plan_id):
    return next(w for w in body["mine"] if w["plan"]["id"] == plan_id)


def join(client, plan_id, user, version=1, **body):
    return client.post(f"/api/plans/{plan_id}/join", json={"plan_version": version, **body}, headers=user)


def accept(client, assignment, user):
    return client.post(
        f"/api/assignments/{assignment['id']}/accept", json={"version": assignment["version"]}, headers=user
    )


def count(table: str) -> int:
    conn = db.connect()
    try:
        return conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]  # noqa: S608 - stała w teście
    finally:
        conn.close()


# --- Lista okienek -------------------------------------------------------------------------------


def test_windows_list_activities_of_others_and_highlight_my_matching_needs(demo):
    body = windows(demo, JULIA, "TOGETHER")
    assert body["mode"] == "TOGETHER"
    ids = [w["plan"]["id"] for w in body["windows"]]
    # Okienko z pasującą potrzebą Julii jest pierwsze; jej własne gotowanie trafia do „mine”.
    assert ids[0] == "together_01"
    assert "together_cook_01" not in ids
    assert [m["plan"]["id"] for m in body["mine"]] == ["together_cook_01"]
    assert all(w["plan"]["mode"] == "TOGETHER" for w in body["windows"])

    ola = window(body, "together_01")
    assert (ola["free_minutes"], ola["spots_left"], ola["taken"], ola["my_request"]) == (15, 2, [], None)
    [suggestion] = ola["suggestions"]
    assert suggestion["need"]["id"] == "pants_01"
    assert suggestion["option"]["delta_minutes"] == 10
    assert suggestion["option"]["steps"][-1]["start_at"] == at("18:45")


def test_along_windows_show_the_trip_that_can_buy_what_tomek_cannot(demo):
    body = windows(demo, MICHAL, "ALONG")
    assert {w["plan"]["id"] for w in body["windows"]} == {"along_01", "along_zabka_01"}
    zabka = window(body, "along_zabka_01")
    assert zabka["plan"]["host"]["display_name"] == "Kasia"
    assert [(s["need"]["id"], s["option"]["delta_minutes"]) for s in zabka["suggestions"]] == [("buy_01", 3)]
    # Tomek tylko odbiera opłacone rzeczy, więc zakup baterii nie jest u niego sugestią.
    assert "buy_01" not in [s["need"]["id"] for s in window(body, "along_01")["suggestions"]]


def test_closed_and_blocked_windows_are_not_listed(demo):
    demo.post("/api/demo/clock", json={"delta_minutes": 16})  # po accept_until planu Tomka (T+15)
    assert "along_01" not in [w["plan"]["id"] for w in windows(demo, JULIA, "ALONG")["windows"]]

    conn = db.connect()
    with db.transaction(conn):
        conn.execute("INSERT INTO blocks (blocker_id, blocked_id) VALUES ('u_ola', 'u_julia')")
    conn.close()
    assert "together_01" not in [w["plan"]["id"] for w in windows(demo, JULIA, "TOGETHER")["windows"]]
    assert join(demo, "together_01", JULIA, need_id="pants_01").status_code == 404  # bez ujawniania blokady


# --- Podgląd i prośba ----------------------------------------------------------------------------


def test_dry_run_previews_the_slot_without_writing_anything(demo):
    before = (count("needs"), count("assignments"), count("fusions"))
    response = join(demo, "together_01", JULIA, need=PANTS_DRAFT, dry_run=True)
    assert response.status_code == 200
    preview = response.json()["preview"]
    assert preview["fits"] is True
    assert (preview["start_at"], preview["end_at"], preview["extra_minutes"]) == (
        at("18:45"),
        at("18:55"),
        10,
    )
    assert [s["kind"] for s in preview["option"]["steps"]] == ["BASE", "EXTRA"]
    assert (count("needs"), count("assignments"), count("fusions")) == before


def test_dry_run_explains_why_it_does_not_fit(demo):
    too_long = {**PANTS_DRAFT, "service_minutes": 20}
    preview = join(demo, "together_01", JULIA, need=too_long, dry_run=True).json()["preview"]
    assert (preview["fits"], preview["code"], preview["option"]) == (False, "TIME_WINDOW", None)
    assert preview["reason"] == "Dostępne od 18:45 do 19:00: za mało czasu na 20 min."


def test_join_with_existing_need_is_requester_consent_and_waits_for_host(demo):
    response = join(demo, "together_01", JULIA, need_id="pants_01")
    assert response.status_code == 201
    assignment = response.json()["assignment"]
    assert (assignment["status"], assignment["host_decision"], assignment["requester_decision"]) == (
        "PARTIALLY_ACCEPTED",
        "PENDING",
        "ACCEPTED",
    )
    assert (assignment["proposed_start_at"], assignment["proposed_end_at"]) == (at("18:45"), at("18:55"))

    again = join(demo, "together_01", JULIA, need_id="pants_01")  # podwójne kliknięcie
    assert again.status_code == 200
    assert again.json()["assignment"]["id"] == assignment["id"]
    assert window(windows(demo, JULIA, "TOGETHER"), "together_01")["my_request"]["id"] == assignment["id"]

    request = mine(windows(demo, OLA, "TOGETHER"), "together_01")["requests"][0]
    assert request["assignment"]["id"] == assignment["id"]
    assert request["check"] == {
        "fits": True,
        "code": None,
        "reason": None,
        "start_at": at("18:45"),
        "end_at": at("18:55"),
        "extra_minutes": 10,
        "moved": False,
    }


def test_join_with_draft_creates_need_and_request_in_one_step(demo):
    response = join(demo, "along_zabka_01", JULIA, need=WATER_DRAFT)
    assert response.status_code == 201
    need = response.json()["need"]
    assert (need["title"], need["required_tags"], need["allowed_modes"]) == (
        "Kupić wodę",
        ["zakup"],
        ["ALONG"],
    )
    assert (need["service_place_id"], need["handover_place_id"], need["estimated_cost_grosz"]) == (
        "sklep",
        "wydzial",
        300,
    )
    assert response.json()["assignment"]["estimated_cost_grosz"] == 300


def test_join_refuses_own_plan_wrong_version_and_infeasible_requests(demo):
    assert join(demo, "together_01", OLA, need=PANTS_DRAFT).json()["error"]["code"] == "OWN_PLAN"
    assert join(demo, "together_01", JULIA, version=2, need_id="pants_01").json()["error"]["code"] == (
        "VERSION_CONFLICT"
    )
    both = join(demo, "together_01", JULIA, need_id="pants_01", need=PANTS_DRAFT)
    assert both.status_code == 400

    expensive = {**WATER_DRAFT, "estimated_cost_grosz": 4000, "max_cost_grosz": 5000}
    over_cost = join(demo, "along_zabka_01", JULIA, need=expensive)
    assert over_cost.status_code == 409
    assert over_cost.json()["error"]["code"] == "NOT_FEASIBLE"
    assert over_cost.json()["error"]["details"] == {"code": "OVER_COST"}

    off_route = join(demo, "along_zabka_01", JULIA, need={**WATER_DRAFT, "service_place_id": "paczkomat"})
    assert off_route.status_code == 400
    assert "need.service_place_id" in off_route.json()["error"]["details"]["fields"]
    assert count("needs") == 10 + 10  # 10 otwartych + 10 z historii seeda, nic nowego


def test_join_after_ttl_is_refused_by_server_clock(demo):
    demo.post("/api/demo/clock", json={"delta_minutes": 16})
    response = join(demo, "along_01", JULIA, need_id="print_01")
    assert (response.status_code, response.json()["error"]["code"]) == (409, "PLAN_EXPIRED")


# --- Gospodarz przyjmuje -------------------------------------------------------------------------


def test_scenario_b_from_requests_counts_marginal_cost_and_fills_the_budget(demo):
    julia = join(demo, "together_01", JULIA, need_id="pants_01").json()["assignment"]
    adam = join(demo, "together_01", ADAM, need_id="pocket_01").json()["assignment"]
    # Adam sam zaczyna o 18:55, więc osobno Ola czekałaby 10 min: +15.
    assert (adam["proposed_start_at"], adam["extra_minutes"]) == (at("18:55"), 15)

    confirmed = accept(demo, julia, OLA)
    assert confirmed.status_code == 200
    assert confirmed.json()["assignment"]["status"] == "CONFIRMED"
    assert confirmed.json()["reservation"]["extra_minutes"] == 10

    ola = mine(windows(demo, OLA, "TOGETHER"), "together_01")
    assert (ola["free_minutes"], ola["spots_left"]) == (5, 1)
    [request] = ola["requests"]
    # Po Julii czekanie znika: koszt krańcowy Adama to 5 min, to samo okno.
    assert (request["check"]["fits"], request["check"]["extra_minutes"], request["check"]["moved"]) == (
        True,
        5,
        False,
    )

    adam_now = request["assignment"]
    second = accept(demo, adam_now, OLA)
    assert second.status_code == 200
    assert second.json()["assignment"]["status"] == "CONFIRMED"
    assert second.json()["reservation"]["extra_minutes"] == 5
    assert mine(windows(demo, OLA, "TOGETHER"), "together_01")["free_minutes"] == 0
    # Okno Oli dla innych: zajęte godziny bez nazwisk.
    taken = window(windows(demo, KASIA, "TOGETHER"), "together_01")["taken"]
    assert taken == [
        {"start_at": at("18:45"), "end_at": at("18:55")},
        {"start_at": at("18:55"), "end_at": at("19:00")},
    ]


def test_limit_10_excludes_adam_already_at_request_time(demo):
    demo.patch("/api/plans/together_01", json={"version": 1, "extra_budget_minutes": 10}, headers=OLA)
    assert join(demo, "together_01", JULIA, version=2, need_id="pants_01").status_code == 201
    adam = join(demo, "together_01", ADAM, version=2, need_id="pocket_01")
    assert adam.status_code == 409
    assert adam.json()["error"]["details"] == {"code": "TIME_WINDOW"}


def test_request_that_no_longer_fits_stays_pending_and_cannot_be_confirmed(demo):
    demo.patch("/api/plans/along_zabka_01", json={"version": 1, "max_requests": 1}, headers=KASIA)
    michal = join(demo, "along_zabka_01", MICHAL, version=2, need_id="buy_01").json()["assignment"]
    julia = join(demo, "along_zabka_01", JULIA, version=2, need=WATER_DRAFT).json()["assignment"]
    assert accept(demo, michal, KASIA).json()["assignment"]["status"] == "CONFIRMED"

    [request] = mine(windows(demo, KASIA, "ALONG"), "along_zabka_01")["requests"]
    assert (request["check"]["fits"], request["check"]["code"]) == (False, "CAPACITY")
    refused = accept(demo, julia, KASIA)
    assert refused.status_code == 409
    after = demo.get(f"/api/assignments/{julia['id']}", headers=JULIA).json()["assignment"]
    assert (after["status"], after["host_decision"]) == ("PARTIALLY_ACCEPTED", "PENDING")


def test_moved_slot_becomes_host_counter_proposal_and_needs_requester_consent_again(demo):
    julia = join(demo, "together_01", JULIA, need=PANTS_DRAFT).json()["assignment"]
    adam = join(demo, "together_01", ADAM, need=POCKET_DRAFT).json()["assignment"]
    # Oboje policzeni osobno od 18:45; Ola najpierw przyjmuje Adama.
    assert (julia["proposed_start_at"], adam["proposed_start_at"]) == (at("18:45"), at("18:45"))
    assert accept(demo, adam, OLA).json()["assignment"]["status"] == "CONFIRMED"

    [request] = mine(windows(demo, OLA, "TOGETHER"), "together_01")["requests"]
    assert (request["check"]["start_at"], request["check"]["end_at"], request["check"]["moved"]) == (
        at("18:50"),
        at("19:00"),
        True,
    )
    moved = accept(demo, julia, OLA).json()["assignment"]
    assert (moved["status"], moved["host_decision"], moved["requester_decision"]) == (
        "PARTIALLY_ACCEPTED",
        "ACCEPTED",
        "PENDING",
    )
    assert (moved["proposed_start_at"], moved["proposed_end_at"], moved["extra_minutes"]) == (
        at("18:50"),
        at("19:00"),
        10,
    )
    # Nowy termin czeka na Julię, nie na Olę.
    assert mine(windows(demo, OLA, "TOGETHER"), "together_01")["requests"] == []
    confirmed = accept(demo, moved, JULIA).json()
    assert confirmed["assignment"]["status"] == "CONFIRMED"
    assert confirmed["reservation"]["extra_minutes"] == 10  # razem 5 + 10 = 15, limit Oli


# --- Kontrakt ------------------------------------------------------------------------------------


def test_responses_match_contract_fixtures(demo):
    contract = Path(__file__).resolve().parents[2] / "contract" / "fixtures"

    def load(name):
        return json.loads((contract / name).read_text(encoding="utf-8"))

    julia = windows(demo, JULIA, "TOGETHER")
    expected = load("windows-together-julia.json")
    assert set(julia) == set(expected)
    assert set(window(julia, "together_01")) == set(expected["windows"][0])
    assert window(julia, "together_01")["suggestions"] == expected["windows"][0]["suggestions"]

    preview = join(demo, "together_01", JULIA, need=PANTS_DRAFT, dry_run=True).json()
    assert preview == load("join-preview-pants.json")

    created = join(demo, "together_01", JULIA, need_id="pants_01").json()
    expected_created = load("join-created-pants_01.json")
    assert set(created) == set(expected_created)
    assert set(created["assignment"]) == set(expected_created["assignment"])
    join(demo, "together_01", ADAM, need_id="pocket_01")

    ola = mine(windows(demo, OLA, "TOGETHER"), "together_01")
    expected_ola = mine(load("windows-together-ola-requests.json"), "together_01")
    assert set(ola) == set(expected_ola)
    assert [r["check"] for r in ola["requests"]] == [r["check"] for r in expected_ola["requests"]]
