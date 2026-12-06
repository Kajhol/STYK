"""Fuzja zainteresowań (fotografia + natura): tabela par, silnik, endpointy, propozycje LLM do przeglądu."""

from app import config
from app.ai import interests
from app.db import seed
from tests.conftest import as_user
from tests.test_api_fusions import accept, propose

KASIA, ADAM, TOMEK = as_user("u_kasia"), as_user("u_adam"), as_user("u_tomek")
PLACES = {"b33": "Ośrodek Sportu", "akademik": "Akademik"}


def test_every_pair_becomes_a_tag_requirement_in_the_seed():
    for pair in interests.PAIRS:
        assert (pair.guest_tag, pair.capability["tag"]) in seed.TAG_REQUIREMENTS


def test_engine_matches_photo_walk_like_any_together_fusion(demo):
    matches = demo.get("/api/plans/together_photo_01/matches", headers=KASIA).json()
    assert matches["best"]["need_ids"] == ["outdoor_01"]
    assert matches["best"]["delta_minutes"] == 30  # cały udział Adama mieści się w limicie Kasi
    limited = demo.get("/api/plans/together_photo_01/matches?extra_budget_minutes=20", headers=KASIA).json()
    assert limited["best"] is None  # 30 min > 20 min: silnik nie naciąga limitu


def test_interest_fusions_are_named_for_both_sides_and_hidden_from_others(demo):
    for user, role in ((KASIA, "host"), (ADAM, "guest")):
        [fusion] = demo.get("/api/ai/interest-fusions", headers=user).json()["interest_fusions"]
        assert fusion["title"] == "Fotografia w naturze" and fusion["role"] == role
        assert (fusion["plan"]["id"], fusion["need"]["id"]) == ("together_photo_01", "outdoor_01")
        assert fusion["interests"] == ["fotografia", "outdoor"] and fusion["source"] == "table"
    assert demo.get("/api/ai/interest-fusions", headers=TOMEK).json()["interest_fusions"] == []
    assert demo.get("/api/ai/interest-fusions").status_code == 401


def test_interest_fusion_needs_both_consents(demo):
    created = propose(demo, "together_photo_01", ["outdoor_01"], KASIA)
    assert created.status_code == 201, created.json()
    assignment = created.json()["assignments"][0]
    assert assignment["status"] == "PARTIALLY_ACCEPTED"  # Kasia wybrała, Adam jeszcze nie
    confirmed = accept(demo, assignment, ADAM).json()["assignment"]
    assert confirmed["status"] == "CONFIRMED"
    # Zarezerwowana potrzeba nie jest już proponowana jako fuzja zainteresowań.
    assert demo.get("/api/ai/interest-fusions", headers=ADAM).json()["interest_fusions"] == []


def test_need_draft_rules_recognise_nature_without_llm(demo, monkeypatch):
    monkeypatch.setattr(config, "ANTHROPIC_API_KEY", "")
    body = demo.post(
        "/api/ai/need-draft", json={"text": "lubię naturę, chcę wyjść na dwór"}, headers=ADAM
    ).json()
    assert body["draft"]["required_tags"] == ["outdoor"] and body["source"] == "rules"


def test_known_pair_is_active_without_asking_llm():
    def fail(*_):
        raise AssertionError("LLM nie powinien być pytany o znaną parę")

    suggestion = interests.suggest_pair("outdoor", "fotografia", PLACES, fail)
    assert (suggestion.title, suggestion.source, suggestion.known) == ("Fotografia w naturze", "table", True)


def test_llm_pair_is_only_a_suggestion_for_review():
    def llm(*_):
        return {
            "title": "Muzyka przy gotowaniu",
            "description": "Gotujecie, ktoś gra na gitarze.",
            "place_ids": ["b33"],
        }

    suggestion = interests.suggest_pair("muzyka", "gotowanie", PLACES, llm)
    assert (suggestion.source, suggestion.known, suggestion.place_ids) == ("llm", False, ("b33",))
    assert ("gotowanie", suggestion.title) not in interests.tag_requirements()


def test_invalid_llm_pair_falls_back_to_rules():
    bad = (
        {"title": "X", "description": "Opis", "place_ids": ["pokoj_12"]},  # miejsce spoza katalogu
        {"title": "Nowa przyjaźń", "description": "Opis", "place_ids": []},  # zakazane twierdzenie
        {"title": "x" * 80, "description": "Opis", "place_ids": []},  # za długie
    )
    for data in bad:
        suggestion = interests.suggest_pair("muzyka", "gotowanie", PLACES, lambda *_, d=data: d)
        assert (suggestion.source, suggestion.known) == ("rules", False)
    assert (
        interests.suggest_pair("muzyka", "gotowanie", PLACES, lambda *_: None).title == "Muzyka + gotowanie"
    )


def test_suggest_endpoint_validates_and_never_activates_new_pairs(demo, monkeypatch):
    monkeypatch.setattr(config, "ANTHROPIC_API_KEY", "")
    body = demo.post(
        "/api/ai/interest-pairs/suggest",
        json={"interest_a": "muzyka", "interest_b": "gotowanie"},
        headers=ADAM,
    ).json()
    assert (body["source"], body["active"], body["review_required"]) == ("rules", False, True)
    known = demo.post(
        "/api/ai/interest-pairs/suggest",
        json={"interest_a": "fotografia", "interest_b": "outdoor"},
        headers=ADAM,
    ).json()
    assert (known["active"], known["suggestion"]["title"]) == (True, "Fotografia w naturze")
    empty = demo.post(
        "/api/ai/interest-pairs/suggest", json={"interest_a": "", "interest_b": "x"}, headers=ADAM
    )
    assert empty.status_code == 400
