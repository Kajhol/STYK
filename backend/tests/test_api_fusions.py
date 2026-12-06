"""Fuzje i przypisania przez API: wybór gospodarza, zgody, rezerwacja, TTL, anulowanie (T07–T10)."""

import json
import threading
from pathlib import Path

from app import config, db
from tests.conftest import as_user

CONTRACT = Path(__file__).resolve().parents[2] / "contract" / "fixtures"
TOMEK, JULIA, ADAM, OLA = (as_user(u) for u in ("u_tomek", "u_julia", "u_adam", "u_ola"))
MICHAL, KASIA = as_user("u_michal"), as_user("u_kasia")


def propose(client, plan_id, need_ids, host, version=1, **extra):
    body = {"plan_id": plan_id, "plan_version": version, "need_ids": need_ids, **extra}
    return client.post("/api/fusions", json=body, headers=host)


def accept(client, assignment, user, version=None):
    version = assignment["version"] if version is None else version
    return client.post(f"/api/assignments/{assignment['id']}/accept", json={"version": version}, headers=user)


def by_need(response) -> dict:
    return {a["need"]["id"]: a for a in response.json()["assignments"]}


def active_reservations(need_id: str) -> int:
    conn = db.connect()
    try:
        query = "SELECT COUNT(*) FROM reservations WHERE need_id = ? AND status = 'ACTIVE'"
        return conn.execute(query, (need_id,)).fetchone()[0]
    finally:
        conn.close()


def at(hhmm: str) -> str:
    return f"2026-12-06T{hhmm}:00+01:00"


# --- Wybór gospodarza ------------------------------------------------------------------------


def test_host_choice_creates_fusion_in_contract_shape(demo):
    response = propose(demo, "together_01", ["pants_01"], OLA)
    assert response.status_code == 201
    body = response.json()
    expected = json.loads((CONTRACT / "fusion-created.json").read_text(encoding="utf-8"))
    assert set(body["fusion"]) == set(expected["fusion"])
    assert set(body["assignments"][0]) == set(expected["assignments"][0])
    assert (body["fusion"]["delta_minutes"], body["fusion"]["status"]) == (10, "PROPOSED")
    assignment = body["assignments"][0]
    assert (assignment["status"], assignment["host_decision"], assignment["requester_decision"]) == (
        "PARTIALLY_ACCEPTED",
        "ACCEPTED",
        "PENDING",
    )
    assert (assignment["proposed_start_at"], assignment["proposed_end_at"]) == (at("18:45"), at("18:55"))
    assert (assignment["extra_minutes"], assignment["version"]) == (10, 1)


def test_bundle_delta_is_split_so_whole_plan_budget_adds_up(demo):
    assignments = by_need(propose(demo, "along_01", ["print_01", "battery_01", "handover_01"], TOMEK))
    assert sum(a["extra_minutes"] for a in assignments.values()) == 6
    assert assignments["handover_01"]["proposed_start_at"] == at("10:15")  # odbiór w Akademiku
    assert assignments["handover_01"]["proposed_end_at"] == at("10:33")  # Wydział: trasa 12 + 6 min


def test_only_host_chooses_and_only_parties_see(demo):
    assert propose(demo, "together_01", ["pants_01"], JULIA).status_code == 403
    assignment = propose(demo, "together_01", ["pants_01"], OLA).json()["assignments"][0]
    assert demo.get(f"/api/assignments/{assignment['id']}", headers=KASIA).status_code == 403
    assert demo.get(f"/api/assignments/{assignment['id']}").status_code == 401
    assert [a["id"] for a in demo.get("/api/assignments", headers=JULIA).json()["assignments"]] == [
        assignment["id"]
    ]
    assert demo.get("/api/assignments", headers=KASIA).json()["assignments"] == []


def test_choice_over_limit_is_refused_or_raises_limit_explicitly(demo):
    demo.patch("/api/plans/along_01", json={"version": 1, "extra_budget_minutes": 4}, headers=TOMEK)
    over = propose(demo, "along_01", ["print_01", "battery_01", "handover_01"], TOMEK, version=2)
    assert over.status_code == 409
    assert over.json()["error"]["code"] == "OVER_BUDGET"
    assert over.json()["error"]["details"] == {"delta_minutes": 6, "extra_budget_minutes": 4}
    raised = propose(
        demo, "along_01", ["print_01", "battery_01", "handover_01"], TOMEK, version=2, extra_budget_minutes=8
    )
    assert raised.status_code == 201
    assert raised.json()["fusion"]["plan_version"] == 3  # nowy limit = nowa wersja planu


def test_infeasible_choice_is_validation_error(demo):
    response = propose(demo, "along_01", ["parcel_01"], TOMEK)
    assert response.status_code == 400
    assert "Paczkomat InPost GLI13A" in response.json()["error"]["details"]["fields"]["need_ids"]


# --- T08: jednostronna zgoda nie potwierdza; powtórzenie nie tworzy duplikatu ---------------


def test_t08_one_side_is_not_enough_and_repeat_is_idempotent(demo):
    assignment = propose(demo, "together_01", ["pants_01"], OLA).json()["assignments"][0]
    assert active_reservations("pants_01") == 0  # sama zgoda gospodarza niczego nie rezerwuje
    again = accept(demo, assignment, OLA)
    assert again.status_code == 200 and again.json()["assignment"]["version"] == 1

    confirmed = accept(demo, assignment, JULIA)
    assert confirmed.status_code == 200
    body = confirmed.json()
    assert (body["assignment"]["status"], body["assignment"]["version"]) == ("CONFIRMED", 2)
    assert body["reservation"]["status"] == "CONFIRMED"
    assert (body["reservation"]["start_at"], body["reservation"]["end_at"]) == (at("18:45"), at("18:55"))

    repeat = accept(demo, assignment, JULIA, version=1)  # klik drugi raz ze starą wersją
    assert repeat.status_code == 200 and repeat.json()["assignment"]["version"] == 2
    assert active_reservations("pants_01") == 1
    assert (
        demo.get("/api/assignments", headers=JULIA).json()["assignments"][0]["need"]["status"] == "RESERVED"
    )


def test_confirmed_window_shapes_next_matches(demo):
    assignment = propose(demo, "together_01", ["pants_01"], OLA).json()["assignments"][0]
    accept(demo, assignment, JULIA)
    best = demo.get("/api/plans/together_01/matches", headers=OLA).json()["best"]
    assert best["need_ids"] == ["pocket_01"]
    assert best["delta_minutes"] == 5  # 10 min Julii już zarezerwowane, Adam dochodzi po niej


# --- T07: po TTL brak nowej akceptacji; wcześniejszy CONFIRMED obowiązuje --------------------


def test_t07_ttl_is_enforced_by_server_clock(demo, monkeypatch):
    assignments = by_need(propose(demo, "along_01", ["print_01", "battery_01"], TOMEK))
    monkeypatch.setattr(config, "NOW_OVERRIDE", at("10:05"))
    assert accept(demo, assignments["battery_01"], ADAM).json()["assignment"]["status"] == "CONFIRMED"

    monkeypatch.setattr(config, "NOW_OVERRIDE", at("10:15"))  # = accept_until
    late = accept(demo, assignments["print_01"], JULIA)
    assert late.status_code == 409
    assert late.json()["error"]["code"] == "PLAN_EXPIRED"
    statuses = {
        a["need"]["id"]: a["status"]
        for a in demo.get("/api/assignments", headers=TOMEK).json()["assignments"]
    }
    assert statuses == {"battery_01": "CONFIRMED", "print_01": "EXPIRED"}
    assert propose(demo, "along_01", ["handover_01"], TOMEK).json()["error"]["code"] == "PLAN_EXPIRED"


# --- T09: dwie równoczesne rezerwacje tej samej potrzeby -> najwyżej jedna -------------------


def test_t09_two_simultaneous_accepts_reserve_need_once(demo):
    plan = {
        "mode": "ALONG",
        "preset_id": "ksero",
        "title": "Też idę na ksero",
        "start_at": at("10:20"),
        "place_ids": ["akademik", "ksero", "wydzial"],
        "capability_tags": ["odbior"],
        "extra_budget_minutes": 5,
    }
    other = demo.post("/api/plans", json=plan, headers=MICHAL).json()["plan"]
    first = propose(demo, "along_01", ["print_01"], TOMEK).json()["assignments"][0]
    second = propose(demo, other["id"], ["print_01"], MICHAL).json()["assignments"][0]

    barrier = threading.Barrier(2)
    results = []

    def julia_accepts(assignment):
        barrier.wait()
        results.append(accept(demo, assignment, JULIA))

    threads = [threading.Thread(target=julia_accepts, args=(a,)) for a in (first, second)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    assert sorted(r.status_code for r in results) == [200, 409]
    assert [r.json()["error"]["code"] for r in results if r.status_code == 409] == ["NEED_RESERVED"]
    assert active_reservations("print_01") == 1
    statuses = sorted(a["status"] for a in demo.get("/api/assignments", headers=JULIA).json()["assignments"])
    assert statuses == ["CONFIRMED", "EXPIRED"]


def test_t09_whole_plan_budget_is_never_exceeded(demo):
    demo.patch("/api/plans/along_01", json={"version": 1, "extra_budget_minutes": 4}, headers=TOMEK)
    pair = by_need(propose(demo, "along_01", ["print_01", "battery_01"], TOMEK, version=2))
    single = propose(demo, "along_01", ["handover_01"], TOMEK, version=2).json()["assignments"][0]
    accept(demo, pair["print_01"], JULIA)
    accept(demo, pair["battery_01"], ADAM)  # 2 + 2 = cały limit 4
    late = accept(demo, single, MICHAL)
    assert late.status_code == 409
    assert late.json()["error"]["code"] == "OVER_BUDGET"
    assert active_reservations("handover_01") == 0


def test_reserved_need_cannot_be_proposed_again(demo):
    accept(demo, propose(demo, "together_01", ["pants_01"], OLA).json()["assignments"][0], JULIA)
    again = propose(demo, "together_01", ["pants_01", "pocket_01"], OLA)
    assert again.status_code == 409 and again.json()["error"]["code"] == "NEED_RESERVED"


# --- T10: zmiana po zgodzie jednej strony wymaga nowej zgody; anulowanie zwalnia -------------


def test_t10_plan_change_after_host_consent_needs_new_agreement(demo):
    assignment = propose(demo, "together_01", ["pants_01"], OLA).json()["assignments"][0]
    demo.patch("/api/plans/together_01", json={"version": 1, "title": "Przerabiam i skracam"}, headers=OLA)
    stale = accept(demo, assignment, JULIA)
    assert stale.status_code == 409 and stale.json()["error"]["code"] == "VERSION_CONFLICT"
    assert demo.get(f"/api/assignments/{assignment['id']}", headers=JULIA).json()["assignment"]["status"] == (
        "EXPIRED"
    )
    renewed = propose(demo, "together_01", ["pants_01"], OLA, version=2).json()["assignments"][0]
    assert accept(demo, renewed, JULIA).json()["assignment"]["status"] == "CONFIRMED"


def test_t10_need_change_also_invalidates_and_wrong_version_is_conflict(demo):
    assignment = propose(demo, "together_01", ["pocket_01"], OLA).json()["assignments"][0]
    wrong = accept(demo, assignment, ADAM, version=7)
    assert wrong.json()["error"] == {
        "status": 409,
        "code": "VERSION_CONFLICT",
        "message": "Propozycja się zmieniła. Sprawdź nowe warunki i zdecyduj ponownie.",
        "details": {"current_version": 1},
    }
    demo.patch("/api/needs/pocket_01", json={"version": 1, "title": "Zaszyć dwie kieszenie"}, headers=ADAM)
    assert accept(demo, assignment, ADAM).status_code == 409


def test_t10_cancel_releases_need_and_budget(demo):
    assignment = propose(demo, "together_01", ["pants_01"], OLA).json()["assignments"][0]
    confirmed = accept(demo, assignment, JULIA).json()["assignment"]
    cancelled = demo.post(
        f"/api/assignments/{assignment['id']}/cancel", json={"version": confirmed["version"]}, headers=JULIA
    )
    assert cancelled.json()["assignment"]["status"] == "CANCELLED"
    assert "reservation" not in cancelled.json()
    assert active_reservations("pants_01") == 0
    best = demo.get("/api/plans/together_01/matches", headers=OLA).json()["best"]
    assert best["need_ids"] == ["pants_01", "pocket_01"]  # potrzeba wróciła, budżet znów 15 min


def test_cancel_after_deadline_does_not_reopen_need(demo, monkeypatch):
    assignment = propose(demo, "together_01", ["pants_01"], OLA).json()["assignments"][0]
    confirmed = accept(demo, assignment, JULIA).json()["assignment"]
    monkeypatch.setattr(config, "NOW_OVERRIDE", at("19:30"))
    demo.post(
        f"/api/assignments/{assignment['id']}/cancel", json={"version": confirmed["version"]}, headers=OLA
    )
    need = demo.get("/api/needs/pants_01/matches", headers=JULIA).json()["need"]
    assert need["status"] == "EXPIRED"


def test_decline_is_final_for_that_proposal_without_consequences(demo):
    assignment = propose(demo, "together_01", ["pants_01"], OLA).json()["assignments"][0]
    declined = demo.post(f"/api/assignments/{assignment['id']}/decline", json={"version": 1}, headers=JULIA)
    assert declined.json()["assignment"]["status"] == "DECLINED"
    assert accept(demo, assignment, JULIA, version=2).status_code == 409
    assert demo.get("/api/plans/together_01/matches", headers=OLA).json()["best"]["need_ids"] == [
        "pants_01",
        "pocket_01",
    ]  # odmowa nie wyklucza z puli i nie jest karą
