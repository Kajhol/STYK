"""GET /api/me/home: aktywne plany, potrzeby i propozycje czekające na decyzję aktora."""

from tests.conftest import as_user
from tests.test_api_fusions import OLA, propose


def home(client, user):
    response = client.get("/api/me/home", headers=user)
    assert response.status_code == 200
    return response.json()


def test_home_requires_user(demo):
    assert demo.get("/api/me/home").status_code == 401


def test_home_lists_only_own_active_items(demo):
    body = home(demo, OLA)
    assert set(body) == {"plans", "needs", "assignments_to_decide"}
    assert {plan["host"]["id"] for plan in body["plans"]} <= {"u_ola"}
    assert "together_01" in {plan["id"] for plan in body["plans"]}
    assert body["assignments_to_decide"] == []


def test_proposal_waits_only_for_the_side_that_has_not_decided(demo):
    created = propose(demo, "together_01", ["pants_01"], OLA).json()["assignments"][0]
    requester = as_user(created["need"]["requester"]["id"])
    assert home(demo, OLA)["assignments_to_decide"] == []  # gospodarz już zaakceptował, wybierając
    waiting = home(demo, requester)
    assert [a["id"] for a in waiting["assignments_to_decide"]] == [created["id"]]
    assert "pants_01" in {need["id"] for need in waiting["needs"]}
