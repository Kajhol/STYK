"""Wykonanie (T11), prywatna zgoda i Role Switch (T12) przez API, na seedzie demo (§5, §9)."""

import json
from pathlib import Path

from tests.conftest import as_user
from tests.test_api_fusions import accept, propose

CONTRACT = Path(__file__).resolve().parents[2] / "contract" / "fixtures"
JULIA, OLA, KASIA = as_user("u_julia"), as_user("u_ola"), as_user("u_kasia")
EMPTY = {"suggestions": []}


def contract(name: str) -> dict:
    return json.loads((CONTRACT / name).read_text(encoding="utf-8"))


def confirmed_sewing(demo) -> dict:
    """Ola wybiera Julię do szycia, Julia akceptuje: potwierdzona fuzja (scenariusz B)."""
    assignment = propose(demo, "together_01", ["pants_01"], OLA).json()["assignments"][0]
    confirmed = accept(demo, assignment, JULIA).json()["assignment"]
    assert confirmed["status"] == "CONFIRMED"
    return confirmed


def complete(demo, assignment_id: str, user: dict):
    return demo.post(f"/api/assignments/{assignment_id}/complete", headers=user)


def completed_sewing(demo) -> str:
    assignment_id = confirmed_sewing(demo)["id"]
    assert complete(demo, assignment_id, OLA).status_code == 200
    assert complete(demo, assignment_id, JULIA).json()["assignment"]["status"] == "COMPLETED"
    return assignment_id


def follow_up(demo, assignment_id: str, user: dict, opt_in: bool = True):
    return demo.post(f"/api/assignments/{assignment_id}/follow-up", json={"opt_in": opt_in}, headers=user)


# --- T11: wykonanie --------------------------------------------------------------------------


def test_t11_completed_only_after_both_parties_confirm(demo):
    assignment = confirmed_sewing(demo)
    first = complete(demo, assignment["id"], OLA).json()["assignment"]
    assert first["status"] == "CONFIRMED" and first["host_confirmed_at"] == "2026-12-06T10:00:00+01:00"
    assert first["requester_confirmed_at"] is None and first["need"]["status"] == "RESERVED"

    again = complete(demo, assignment["id"], OLA).json()["assignment"]
    assert again["version"] == first["version"]  # to samo potwierdzenie drugi raz: bez zmian

    done = complete(demo, assignment["id"], JULIA).json()["assignment"]
    assert (done["status"], done["need"]["status"]) == ("COMPLETED", "COMPLETED")
    assert done["requester_confirmed_at"] is not None and done["version"] == first["version"] + 1
    assert set(done) == set(contract("assignment-completed.json")["assignment"])
    assert complete(demo, assignment["id"], JULIA).json()["assignment"]["version"] == done["version"]


def test_t11_cannot_confirm_unconfirmed_or_foreign_assignment(demo):
    proposed = propose(demo, "together_01", ["pants_01"], OLA).json()["assignments"][0]
    response = complete(demo, proposed["id"], OLA)
    assert response.status_code == 409 and response.json()["error"]["code"] == "NOT_CONFIRMED"
    accept(demo, proposed, JULIA)
    assert complete(demo, proposed["id"], KASIA).status_code == 403
    assert demo.post(f"/api/assignments/{proposed['id']}/complete").status_code == 401


# --- T12: prywatna zgoda i Role Switch ------------------------------------------------------


def test_t12_consent_only_after_completion_and_only_own_is_visible(demo):
    assignment_id = confirmed_sewing(demo)["id"]
    response = follow_up(demo, assignment_id, OLA)
    assert response.status_code == 409 and response.json()["error"]["code"] == "NOT_COMPLETED"

    complete(demo, assignment_id, OLA)
    complete(demo, assignment_id, JULIA)
    body = follow_up(demo, assignment_id, OLA).json()
    assert body["consent"]["other_user"] == {"id": "u_julia", "display_name": "Julia"}
    assert body["consent"]["opt_in"] is True
    assert set(body) == set(contract("follow-up-consent-ola.json"))
    assert set(body["consent"]) == set(contract("follow-up-consent-ola.json")["consent"])
    # Julia nie widzi zgody Oli ani w swoich zgodach, ani w sugestiach.
    assert demo.get("/api/follow-ups/consents", headers=JULIA).json() == {"consents": []}
    assert follow_up(demo, assignment_id, KASIA).status_code == 403


def test_t12_one_sided_consent_looks_exactly_like_no_consent(demo):
    assignment_id = completed_sewing(demo)
    before = [demo.get("/api/follow-ups", headers=user).json() for user in (OLA, JULIA)]
    follow_up(demo, assignment_id, OLA)
    after = [demo.get("/api/follow-ups", headers=user).json() for user in (OLA, JULIA)]
    assert after == before == [EMPTY, EMPTY]  # bajt w bajt to samo, co bez żadnej zgody


def test_t12_mutual_consent_gives_role_switch_from_the_engine(demo):
    assignment_id = completed_sewing(demo)
    follow_up(demo, assignment_id, OLA)
    follow_up(demo, assignment_id, JULIA)
    expected = contract("follow-ups-mutual.json")["suggestions"][0]
    for user, other in ((OLA, "u_julia"), (JULIA, "u_ola")):
        [suggestion] = demo.get("/api/follow-ups", headers=user).json()["suggestions"]
        assert suggestion["from_assignment_id"] == assignment_id
        assert suggestion["other_user"]["id"] == other
        assert suggestion["roles_swapped"] is True  # Julia teraz gospodarzem, Ola zgłasza potrzebę
        assert (suggestion["plan"]["id"], suggestion["need"]["id"]) == ("together_cook_01", "cook_need_01")
        assert suggestion["option"] == expected["option"]  # liczy silnik, kontrakt to zapis wyniku
        assert set(suggestion) == set(expected)
        assert suggestion["explanation"] == expected["explanation"]
    assert demo.get("/api/follow-ups", headers=KASIA).json() == EMPTY  # osoba trzecia nic nie widzi


def test_t12_withdrawn_consent_or_no_real_match_means_no_suggestion(demo):
    assignment_id = completed_sewing(demo)
    follow_up(demo, assignment_id, OLA)
    follow_up(demo, assignment_id, JULIA)
    follow_up(demo, assignment_id, JULIA, opt_in=False)  # Julia wycofuje zgodę
    assert demo.get("/api/follow-ups", headers=OLA).json() == EMPTY
    assert demo.get("/api/follow-ups/consents", headers=JULIA).json()["consents"][0]["opt_in"] is False

    follow_up(demo, assignment_id, JULIA)
    # Potrzeba Oli przestaje być aktualna: obustronna zgoda zostaje, ale bez dopasowania nie ma sugestii.
    need = demo.get("/api/needs/cook_need_01/matches", headers=OLA).json()["need"]
    patched = demo.patch(
        "/api/needs/cook_need_01", json={"version": need["version"], "service_minutes": 60}, headers=OLA
    )
    assert patched.status_code == 200
    assert demo.get("/api/follow-ups", headers=OLA).json() == EMPTY
