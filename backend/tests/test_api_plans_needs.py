"""Plany i potrzeby przez API: publikacja, zmiana, dopasowania, uprawnienia i T01 (§4.1, §7)."""

from app import config
from tests.conftest import as_user

TOMEK, JULIA, OLA = as_user("u_tomek"), as_user("u_julia"), as_user("u_ola")

NEW_PLAN = {
    "mode": "ALONG",
    "preset_id": "ksero",
    "title": "Idę na ksero",
    "start_at": "2026-12-06T10:30:00+01:00",
    "place_ids": ["akademik", "ksero", "wydzial"],
    "capability_tags": ["odbior"],
    "extra_budget_minutes": 5,
    "ttl_minutes": 10,
    "max_requests": 2,
    "max_cost_grosz": 0,
    "conditions": ["Tylko rzeczy opłacone"],
}

NEW_NEED = {
    "title": "Odbierz mój wydruk",
    "required_tags": ["odbior", "wydruk"],
    "allowed_modes": ["ALONG"],
    "service_place_id": "ksero",
    "handover_place_id": "wydzial",
    "earliest_at": "2026-12-06T10:00:00+01:00",
    "deadline_at": "2026-12-06T11:30:00+01:00",
    "service_minutes": 2,
}


def error(response) -> dict:
    return response.json()["error"]


# --- T01: potrzeba dodana przed planem dostaje dopasowanie po publikacji planu --------------


def test_t01_need_waits_then_plan_published_later_finds_it(demo):
    need = demo.post("/api/needs", json=NEW_NEED, headers=JULIA).json()["need"]
    assert need["status"] == "OPEN" and need["requester"] == {"id": "u_julia", "display_name": "Julia"}
    waiting = demo.get(f"/api/needs/{need['id']}/matches", headers=JULIA).json()
    assert [p["plan"]["id"] for p in waiting["plans"]] == ["along_01"]  # seedowy plan Tomka już pasuje

    created = demo.post("/api/plans", json=NEW_PLAN, headers=TOMEK)
    assert created.status_code == 201
    plan = created.json()["plan"]
    # Akademik -> Ksero (AEiI) -> hol AEiI: 6 + 1 min po ulicach z mapy kampusu, nie od użytkownika.
    assert plan["base_end_at"] == "2026-12-06T10:37:00+01:00"
    assert plan["accept_until"] == "2026-12-06T10:10:00+01:00"  # min(T + ttl 10, start)

    matches = demo.get(f"/api/plans/{plan['id']}/matches", headers=TOMEK).json()
    single = next(o for o in matches["alternatives"] if o["need_ids"] == [need["id"]])
    assert single["delta_minutes"] == 2  # obsługa na ksero, przekazanie w punkcie docelowym
    assert need["id"] in matches["best"]["need_ids"]

    found = demo.get(f"/api/needs/{need['id']}/matches", headers=JULIA).json()["plans"]
    assert {p["plan"]["id"] for p in found} == {"along_01", plan["id"]}
    assert [p["option"]["delta_minutes"] for p in found] == sorted(
        p["option"]["delta_minutes"] for p in found
    )


# --- Plany -----------------------------------------------------------------------------------


def test_create_together_plan_needs_end_of_base_activity(demo):
    body = {
        "mode": "TOGETHER",
        "preset_id": "szycie",
        "title": "Szyję",
        "start_at": "2026-12-06T12:00:00+01:00",
        "place_ids": ["pracownia"],
        "capability_tags": ["maszyna_do_szycia", "szycie_podstawy"],
        "extra_budget_minutes": 15,
    }
    missing = demo.post("/api/plans", json=body, headers=OLA)
    assert missing.status_code == 400
    assert "base_end_at" in error(missing)["details"]["fields"]
    ok = demo.post("/api/plans", json=body | {"base_end_at": "2026-12-06T12:30:00+01:00"}, headers=OLA)
    assert ok.status_code == 201
    plan = ok.json()["plan"]
    assert [c["type"] for c in plan["capabilities"]] == ["ITEM", "SKILL"]  # typ z katalogu presetów


def test_create_plan_reports_all_bad_fields_in_polish(demo):
    bad = NEW_PLAN | {
        "title": " ",
        "extra_budget_minutes": 90,
        "start_at": "2026-12-06T09:00:00+01:00",
        "place_ids": ["akademik", "pokoj_12"],
        "capability_tags": ["kody_odbioru"],
    }
    response = demo.post("/api/plans", json=bad, headers=TOMEK)
    assert response.status_code == 400
    fields = error(response)["details"]["fields"]
    assert fields["extra_budget_minutes"] == "Limit od 0 do 60 minut."
    assert set(fields) == {"title", "extra_budget_minutes", "start_at", "place_ids", "capability_tags"}


def test_type_errors_also_use_contract_error_shape(demo):
    response = demo.post("/api/plans", json=NEW_PLAN | {"extra_budget_minutes": "dużo"}, headers=TOMEK)
    assert response.status_code == 400
    assert error(response)["code"] == "VALIDATION"
    assert "extra_budget_minutes" in error(response)["details"]["fields"]


def test_actor_comes_only_from_demo_header(demo):
    assert error(demo.post("/api/plans", json=NEW_PLAN))["code"] == "UNAUTHENTICATED"
    assert demo.post("/api/plans", json=NEW_PLAN, headers=as_user("u_nieznany")).status_code == 401
    plan = demo.post("/api/plans", json=NEW_PLAN | {"host_id": "u_ola"}, headers=TOMEK).json()["plan"]
    assert plan["host"]["id"] == "u_tomek"


def test_only_host_sees_plan_matches(demo):
    response = demo.get("/api/plans/along_01/matches", headers=JULIA)
    assert response.status_code == 403
    assert error(response)["code"] == "FORBIDDEN"
    assert error(demo.get("/api/plans/nie_ma/matches", headers=TOMEK))["code"] == "NOT_FOUND"


def test_budget_preview_does_not_change_plan(demo):
    preview = demo.get("/api/plans/along_01/matches?extra_budget_minutes=4", headers=TOMEK).json()
    assert preview["preview"] is True and len(preview["best"]["need_ids"]) == 2
    assert demo.get("/api/plans/along_01", headers=TOMEK).json()["plan"]["extra_budget_minutes"] == 8
    assert demo.get("/api/plans/along_01/matches", headers=TOMEK).json()["preview"] is False


def test_host_choice_is_computed_for_exactly_that_set(demo):
    body = demo.get(
        "/api/plans/along_01/matches?extra_budget_minutes=4&need_ids=print_01,battery_01,handover_01",
        headers=TOMEK,
    ).json()
    assert body["best"]["delta_minutes"] == 6  # ponad limit 4: UI blokuje „Zaproponuj”
    assert body["extra_budget_minutes"] == 4
    outside = demo.get("/api/plans/along_01/matches?need_ids=parcel_01", headers=TOMEK).json()
    assert outside["best"] is None  # Kasia jest poza trasą: ten wybór nie jest wykonalny
    other_mode = demo.get("/api/plans/along_01/matches?need_ids=pants_01", headers=TOMEK)
    assert other_mode.status_code == 400  # szycie nie dotyczy trasy Tomka


def test_patch_plan_budget_changes_live_result(demo):
    patched = demo.patch("/api/plans/along_01", json={"version": 1, "extra_budget_minutes": 4}, headers=TOMEK)
    assert patched.status_code == 200
    assert patched.json()["plan"]["version"] == 2
    best = demo.get("/api/plans/along_01/matches", headers=TOMEK).json()["best"]
    assert best["need_ids"] == ["battery_01", "handover_01"]


def test_patch_plan_with_stale_version_is_conflict(demo):
    demo.patch("/api/plans/along_01", json={"version": 1, "title": "Nowy tytuł"}, headers=TOMEK)
    stale = demo.patch("/api/plans/along_01", json={"version": 1, "max_requests": 1}, headers=TOMEK)
    assert stale.status_code == 409
    assert error(stale) == {
        "status": 409,
        "code": "VERSION_CONFLICT",
        "message": "Propozycja się zmieniła. Sprawdź nowe warunki i zdecyduj ponownie.",
        "details": {"current_version": 2},
    }
    assert demo.patch("/api/plans/along_01", json={"version": 2}, headers=JULIA).status_code == 403


def test_cancelled_plan_disappears_from_need_matches(demo):
    demo.patch("/api/plans/together_01", json={"version": 1, "status": "CANCELLED"}, headers=OLA)
    assert demo.get("/api/needs/pants_01/matches", headers=JULIA).json()["plans"] == []


def test_ttl_is_checked_on_server_time(demo, monkeypatch):
    monkeypatch.setattr(config, "NOW_OVERRIDE", "2026-12-06T10:15:00+01:00")  # = accept_until
    plan = demo.get("/api/plans/along_01", headers=TOMEK).json()["plan"]
    assert plan["status"] == "CLOSED_TO_JOIN"
    body = demo.get("/api/plans/along_01/matches", headers=TOMEK).json()
    assert body["best"] is None and body["alternatives"] == []
    assert {r["code"] for r in body["rejected"]} == {"PLAN_EXPIRED"}
    assert demo.get("/api/needs/print_01/matches", headers=JULIA).json()["plans"] == []


# --- Potrzeby --------------------------------------------------------------------------------


def test_create_need_validation(demo):
    bad = NEW_NEED | {
        "title": "",
        "service_place_id": "pokoj_12",
        "deadline_at": "2026-12-06T09:00:00+01:00",
        "estimated_cost_grosz": 500,
        "max_cost_grosz": 0,
    }
    response = demo.post("/api/needs", json=bad, headers=JULIA)
    fields = error(response)["details"]["fields"]
    assert fields["title"] == "Opisz, czego potrzebujesz."
    assert set(fields) == {"title", "service_place_id", "deadline_at", "estimated_cost_grosz"}
    naive = demo.post("/api/needs", json=NEW_NEED | {"earliest_at": "2026-12-06T10:00:00"}, headers=JULIA)
    assert "earliest_at" in error(naive)["details"]["fields"]


def test_only_author_sees_and_changes_need(demo):
    assert demo.get("/api/needs/pants_01/matches", headers=OLA).status_code == 403
    assert (
        demo.patch("/api/needs/pants_01", json={"version": 1, "title": "x"}, headers=OLA).status_code == 403
    )


def test_cancelled_need_leaves_the_radar(demo):
    response = demo.patch("/api/needs/print_01", json={"version": 1, "status": "CANCELLED"}, headers=JULIA)
    assert response.json()["need"]["status"] == "CANCELLED"
    best = demo.get("/api/plans/along_01/matches", headers=TOMEK).json()["best"]
    assert best["need_ids"] == ["battery_01", "handover_01"]


def test_patch_need_deadline_changes_result(demo):
    # Adam potrzebuje skończyć wcześniej niż Ola jest wolna: wypada z paczki szycia.
    patched = demo.patch(
        "/api/needs/pocket_01",
        json={"version": 1, "deadline_at": "2026-12-06T18:58:00+01:00"},
        headers=as_user("u_adam"),
    )
    assert patched.status_code == 200
    body = demo.get("/api/plans/together_01/matches", headers=OLA).json()
    assert body["best"]["need_ids"] == ["pants_01"]
    assert [(r["need"]["id"], r["code"]) for r in body["rejected"]] == [("pocket_01", "TIME_WINDOW")]


def test_patch_plan_allowed_detours_enables_previously_outside_need(demo):
    patched = demo.patch(
        "/api/plans/along_01",
        json={"version": 1, "allowed_detour_place_ids": ["paczkomat"]},
        headers=TOMEK,
    )
    assert patched.status_code == 200
    assert patched.json()["plan"]["allowed_detour_place_ids"] == ["paczkomat"]
    # Z budżetem 8 min paczkomat nie jest już odrzucany za punkt spoza trasy (tylko OVER_BUDGET).
    at_8 = demo.get("/api/plans/along_01/matches", headers=TOMEK).json()
    parcel_rej = next(r for r in at_8["rejected"] if r["need"]["id"] == "parcel_01")
    assert parcel_rej["code"] == "OVER_BUDGET"
    # Odbicie po ulicach to 18 min: przy limicie 20 min paczkomat staje się wykonalną alternatywą
    # (brak PLACE_NOT_ALLOWED).
    matches = demo.get("/api/plans/along_01/matches?extra_budget_minutes=20", headers=TOMEK).json()
    alt_ids = [opt["need_ids"][0] for opt in matches["alternatives"]]
    assert "parcel_01" in alt_ids
    assert all(r["code"] != "PLACE_NOT_ALLOWED" for r in matches["rejected"])
