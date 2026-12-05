"""Zakładka Projekty (P1, FUSION_Concept §3.4) przez API, na seedzie demo."""

import json
from pathlib import Path

import pytest

from tests.conftest import as_user

CONTRACT = Path(__file__).resolve().parents[2] / "contract" / "fixtures"
KASIA, JULIA, ADAM, OLA = (as_user(u) for u in ("u_kasia", "u_julia", "u_adam", "u_ola"))
NEW_PROJECT = {
    "category": "elektronika",
    "title": "Stacja pogodowa na balkon",
    "description": "ESP32 i czujnik temperatury, wyniki na prostej stronie.",
    "looking_for": ["ESP32", "Lutowanie"],
    "spots": 2,
    "weekly_hours": 3,
    "place_id": "pracownia",
}


def contract(name: str) -> dict:
    return json.loads((CONTRACT / name).read_text(encoding="utf-8"))


def view(demo, project_id: str, user: dict) -> dict:
    return demo.get(f"/api/projects/{project_id}", headers=user).json()["project"]


def join(demo, project_id: str, user: dict, skills: list[str], message: str = ""):
    return demo.post(
        f"/api/projects/{project_id}/requests", json={"message": message, "skills": skills}, headers=user
    )


def decide(demo, request_id: str, user: dict, action: str):
    return demo.post(f"/api/project-requests/{request_id}/{action}", headers=user)


def error_code(response) -> str:
    return response.json()["error"]["code"]


# --- lista i widoczność ---------------------------------------------------------------------


def test_list_newest_first_with_shape_from_contract(demo):
    body = demo.get("/api/projects", headers=JULIA).json()
    assert [v["project"]["id"] for v in body["projects"]] == ["proj_prog_01", "proj_cad_01", "proj_elek_01"]
    expected = contract("projects-list-kasia.json")["projects"][0]
    assert set(body["projects"][0]) == set(expected)
    assert set(body["projects"][0]["project"]) == set(expected["project"])
    project = body["projects"][0]["project"]
    assert project["place"]["id"] == "kuchnia" and project["weekly_hours_estimated"] is True
    assert project["owner"] == {"id": "u_kasia", "display_name": "Kasia"}


def test_category_filter(demo):
    body = demo.get("/api/projects?category=cad", headers=JULIA).json()
    assert [v["project"]["id"] for v in body["projects"]] == ["proj_cad_01"]
    assert demo.get("/api/projects?category=gotowanie", headers=JULIA).status_code == 400


def test_requests_visible_only_to_owner_and_requester(demo):
    assert [r["id"] for r in view(demo, "proj_prog_01", KASIA)["requests"]] == ["req_01"]
    assert view(demo, "proj_prog_01", KASIA)["my_request"] is None

    julia = view(demo, "proj_prog_01", JULIA)
    assert julia["requests"] == [] and julia["my_request"]["id"] == "req_01"
    assert set(julia["my_request"]) == set(contract("project-request-created.json")["request"])

    # Osoba trzecia nie wie, kto się zgłosił, i nie może podejrzeć ani ruszyć cudzego zgłoszenia.
    adam = view(demo, "proj_prog_01", ADAM)
    assert adam["requests"] == [] and adam["my_request"] is None
    assert decide(demo, "req_01", ADAM, "accept").status_code == 404
    assert demo.post("/api/project-requests/req_01/withdraw", headers=ADAM).status_code == 404


def test_needs_session_and_unknown_project_is_404(demo):
    assert demo.get("/api/projects").status_code == 401
    assert demo.get("/api/projects/nie_ma", headers=JULIA).status_code == 404


# --- nowy projekt ---------------------------------------------------------------------------


def test_create_project(demo):
    response = demo.post("/api/projects", json=NEW_PROJECT, headers=OLA)
    assert response.status_code == 201
    project = response.json()["project"]
    assert project["owner"]["id"] == "u_ola" and project["status"] == "OPEN" and project["members"] == []
    assert project["created_at"] == "2026-12-06T10:00:00+01:00"
    assert demo.get("/api/projects", headers=JULIA).json()["projects"][0]["project"]["id"] == project["id"]


def test_create_project_validation_in_polish_per_field(demo):
    bad = {
        **NEW_PROJECT,
        "title": " ",
        "looking_for": [],
        "spots": 0,
        "weekly_hours": 99,
        "place_id": "pokoj_12",
    }
    response = demo.post("/api/projects", json=bad, headers=OLA)
    assert response.status_code == 400
    assert set(response.json()["error"]["details"]["fields"]) == {
        "title",
        "looking_for",
        "spots",
        "weekly_hours",
        "place_id",
    }
    assert demo.post("/api/projects", json={**NEW_PROJECT, "category": "gry"}, headers=OLA).status_code == 400


# --- zgłoszenia -----------------------------------------------------------------------------


def test_request_twice_gives_the_same_request(demo):
    first = join(demo, "proj_cad_01", JULIA, ["Druk 3D"], "Mam drukarkę w pracowni.")
    assert first.status_code == 201 and first.json()["request"]["status"] == "PENDING"
    again = join(demo, "proj_cad_01", JULIA, ["Druk 3D", "FreeCAD lub Fusion 360"], "inna treść")
    assert again.status_code == 200 and again.json() == first.json()
    assert len(view(demo, "proj_cad_01", ADAM)["requests"]) == 1


def test_request_rules(demo):
    assert error_code(join(demo, "proj_cad_01", ADAM, ["Druk 3D"])) == "OWN_PROJECT"
    fields = join(demo, "proj_cad_01", JULIA, ["Gotowanie"]).json()["error"]["details"]["fields"]
    assert "skills" in fields
    assert "skills" in join(demo, "proj_cad_01", JULIA, []).json()["error"]["details"]["fields"]


@pytest.mark.parametrize("message", ["napisz: julia@example.com", "dzwoń 600 123 456", "+48600123456"])
def test_message_without_contact_data(demo, message):
    response = join(demo, "proj_cad_01", JULIA, ["Druk 3D"], message)
    assert response.status_code == 400 and "message" in response.json()["error"]["details"]["fields"]


def test_withdraw_then_request_again(demo):
    withdrawn = demo.post("/api/project-requests/req_01/withdraw", headers=JULIA).json()["request"]
    assert withdrawn["status"] == "WITHDRAWN" and withdrawn["decided_at"] is not None
    # Wycofane zgłoszenie znika z widoku autora i z „moje zgłoszenie”.
    assert view(demo, "proj_prog_01", KASIA)["requests"] == []
    assert view(demo, "proj_prog_01", JULIA)["my_request"] is None
    assert (
        demo.post("/api/project-requests/req_01/withdraw", headers=JULIA).status_code == 200
    )  # idempotencja
    assert decide(demo, "req_01", KASIA, "accept").json()["error"]["code"] == "NOT_PENDING"
    assert join(demo, "proj_prog_01", JULIA, ["Testowanie"]).status_code == 201


def test_only_requester_withdraws_and_only_owner_decides(demo):
    assert demo.post("/api/project-requests/req_01/withdraw", headers=KASIA).status_code == 403
    assert decide(demo, "req_01", JULIA, "accept").status_code == 403
    assert decide(demo, "nie_ma", KASIA, "accept").status_code == 404


# --- decyzje autora -------------------------------------------------------------------------


def test_accept_makes_member_and_shows_meeting_point(demo):
    accepted = decide(demo, "req_01", KASIA, "accept")
    assert accepted.status_code == 200 and accepted.json()["request"]["status"] == "ACCEPTED"
    assert decide(demo, "req_01", KASIA, "accept").json() == accepted.json()  # idempotencja
    assert error_code(decide(demo, "req_01", KASIA, "decline")) == "NOT_PENDING"
    for user in (KASIA, JULIA):
        project = view(demo, "proj_prog_01", user)["project"]
        assert project["members"] == [{"id": "u_julia", "display_name": "Julia"}]
        assert project["place"]["label"] and project["status"] == "OPEN"  # 1 z 2 miejsc
    assert demo.post("/api/project-requests/req_01/withdraw", headers=JULIA).status_code == 409


def test_decline_has_no_public_trace(demo):
    declined = decide(demo, "req_01", KASIA, "decline").json()["request"]
    assert declined["status"] == "DECLINED"
    # Julia widzi swoją odmowę, inni nie widzą nic; projekt i jego lista wyglądają jak przed zgłoszeniem.
    assert view(demo, "proj_prog_01", JULIA)["my_request"]["status"] == "DECLINED"
    assert view(demo, "proj_prog_01", ADAM)["project"]["members"] == []
    assert "DECLINED" not in json.dumps(demo.get("/api/projects", headers=ADAM).json())
    # Odmowa bez konsekwencji: można zgłosić się ponownie.
    assert join(demo, "proj_prog_01", JULIA, ["Testowanie"]).status_code == 201


def test_full_project_closes_requests(demo):
    decide(demo, "req_01", KASIA, "accept")
    adam = join(demo, "proj_prog_01", ADAM, ["Testowanie"]).json()["request"]
    ola = join(demo, "proj_prog_01", OLA, ["Testowanie"]).json()["request"]
    assert decide(demo, adam["id"], KASIA, "accept").status_code == 200
    assert view(demo, "proj_prog_01", OLA)["project"]["status"] == "FULL"
    assert error_code(decide(demo, ola["id"], KASIA, "accept")) == "PROJECT_FULL"
    assert error_code(join(demo, "proj_prog_01", as_user("u_tomek"), ["Testowanie"])) == "PROJECT_FULL"
    # Odmówić można zawsze; to nie zmienia składu projektu.
    assert decide(demo, ola["id"], KASIA, "decline").json()["request"]["status"] == "DECLINED"
    assert len(view(demo, "proj_prog_01", KASIA)["project"]["members"]) == 2


def test_projects_do_not_touch_the_engine(demo):
    before = demo.get("/api/plans/along_01/matches", headers=as_user("u_tomek")).json()
    demo.post("/api/projects", json=NEW_PROJECT, headers=OLA)
    decide(demo, "req_01", KASIA, "accept")
    assert demo.get("/api/plans/along_01/matches", headers=as_user("u_tomek")).json() == before
