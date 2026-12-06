"""Asystent AI (app/ai): reguły bez klucza, walidacja odpowiedzi LLM i endpointy /api/ai (AI-1, AI-2, T13).

LLM nigdy nie jest tu wołany naprawdę: w miejsce ``complete`` podajemy funkcję z gotową odpowiedzią,
także celowo błędną, żeby sprawdzić, że do szkicu trafiają tylko wartości z katalogu.
"""

import ast
from datetime import datetime, timedelta
from pathlib import Path

import pytest

from app import clock, config
from app.ai import llm
from app.ai.catalog import build_catalog
from app.ai.draft import draft_need, draft_variants
from app.ai.explain import explain, validate
from app.ai.habits import habits
from app.ai.near import RELATED, similar
from app.ai.offers import offer_hints
from app.db import seed
from app.engine.model import Capability, CapabilityType, Mode, Need, Place, Plan, PlanStop
from tests.conftest import as_user

NOW = clock.parse_iso("2026-12-06T10:00:00+01:00")
JULIA, TOMEK = as_user("u_julia"), as_user("u_tomek")


@pytest.fixture
def catalog():
    capabilities = {}
    for preset in seed.PRESETS:
        for cap in preset["capabilities"]:
            capabilities.setdefault(
                cap["tag"],
                Capability(
                    cap["tag"], CapabilityType(cap["type"]), cap["quantity"], cap["label"], cap["conditions"]
                ),
            )
    return build_catalog(
        seed.PRESETS,
        [Place(place_id, seed.COMMUNITY, label) for place_id, label, _, _ in seed.PLACES],
        capabilities,
        {tag: frozenset({cap}) for tag, cap in seed.TAG_REQUIREMENTS},
    )


def answer(data: dict | None):
    def complete(system: str, user_text: str, schema: dict) -> dict | None:
        assert "STYK" in system and user_text
        assert schema["additionalProperties"] is False
        return data

    return complete


def local(value: datetime) -> str:
    return clock.to_local(value).strftime("%Y-%m-%d %H:%M")


# --- AI-1: reguły (bez klucza) ---------------------------------------------------------------


def test_rules_turn_along_text_into_draft(catalog):
    draft = draft_need(
        "Muszę wydrukować notatki na ksero i oddać na wydziale przed 11:30, 5 min", catalog, NOW
    )
    assert draft.source == "rules"
    assert draft.required_tags == ("przekazanie", "wydruk")
    assert draft.allowed_modes == (Mode.ALONG,)
    assert (draft.service_place_id, draft.handover_place_id) == ("ksero", "wydzial")
    assert local(draft.earliest_at) == "2026-12-06 10:00"  # domyślnie teraz
    assert local(draft.deadline_at) == "2026-12-06 11:30"
    assert draft.service_minutes == 5
    assert draft.filled_by["earliest_at"] == "default" and draft.filled_by["deadline_at"] == "rules"


def test_rules_stationary_need_gets_preset_place_tomorrow_and_default_window(catalog):
    draft = draft_need("Rozdarły mi się spodnie, chcę je zaszyć jutro od 18", catalog, NOW)
    assert draft.required_tags == ("naprawa_odziezy",)
    assert draft.allowed_modes == (Mode.TOGETHER,)
    assert draft.service_place_id == "pracownia"
    assert local(draft.earliest_at) == "2026-12-07 18:00"
    assert local(draft.deadline_at) == "2026-12-07 21:00"


def test_rules_read_cost_in_grosz_and_past_hour_means_tomorrow(catalog):
    draft = draft_need("Kup mi baterie w sklepie do 9:15, max 12,50 zł", catalog, NOW)
    assert draft.required_tags == ("zakupy",) and draft.service_place_id == "sklep"
    assert draft.max_cost_grosz == 1250
    assert local(draft.deadline_at) == "2026-12-07 09:15"


def test_unknown_text_leaves_fields_for_the_user(catalog):
    draft = draft_need("hej", catalog, NOW)
    assert draft.required_tags == () and draft.service_place_id is None
    assert draft.allowed_modes == (Mode.ALONG, Mode.TOGETHER)
    assert draft.title == "hej"


# --- AI-1: walidacja LLM ---------------------------------------------------------------------


LLM_OK = {
    "title": "Odbiór wydruku z ksero",
    "required_tags": ["wydruk"],
    "allowed_modes": ["ALONG"],
    "service_place_id": "ksero",
    "handover_place_id": "wydzial",
    "day": "today",
    "earliest_time": "10:30",
    "deadline_time": "12:00",
    "service_minutes": 3,
    "max_cost_zl": 0,
}


def test_valid_llm_answer_overrides_rules(catalog):
    draft = draft_need("potrzebuję wydruku", catalog, NOW, answer(LLM_OK))
    assert draft.source == "llm"
    assert draft.title == "Odbiór wydruku z ksero"
    assert (draft.service_place_id, draft.handover_place_id) == ("ksero", "wydzial")
    assert local(draft.earliest_at) == "2026-12-06 10:30" and local(draft.deadline_at) == "2026-12-06 12:00"
    assert draft.service_minutes == 3
    assert draft.filled_by["service_place_id"] == "llm"


def test_llm_values_outside_catalog_are_dropped_not_guessed(catalog):
    invented = LLM_OK | {
        "required_tags": ["teleportacja"],
        "allowed_modes": ["FLY"],
        "service_place_id": "pokoj_214",
        "handover_place_id": "",
        "earliest_time": "25:99",
        "deadline_time": "wczoraj",
        "service_minutes": 999,
        "max_cost_zl": 5000,
    }
    draft = draft_need("Wydrukuj mi notatki na ksero", catalog, NOW, answer(invented))
    assert draft.required_tags == ("wydruk",)  # z reguł, nie z LLM
    assert draft.service_place_id == "ksero" and draft.handover_place_id is None
    assert draft.service_minutes == 10 and draft.max_cost_grosz == 0
    assert draft.filled_by["required_tags"] == "rules" and draft.filled_by["service_minutes"] == "default"


def test_llm_failure_falls_back_to_rules(catalog):
    draft = draft_need("Wydrukuj mi notatki na ksero", catalog, NOW, answer(None))
    assert draft.source == "rules" and draft.required_tags == ("wydruk",)


def test_window_from_llm_must_make_sense(catalog):
    backwards = LLM_OK | {"earliest_time": "12:00", "deadline_time": "11:00"}
    draft = draft_need("wydruk", catalog, NOW, answer(backwards))
    assert draft.earliest_at < draft.deadline_at


# --- AI-2: ukryte zasoby ---------------------------------------------------------------------


def test_offer_rules_suggest_only_new_capabilities(catalog):
    hints = offer_hints("Idę na ksero, potem do sklepu", ["odbior"], catalog, "ksero")
    assert hints.source == "rules"
    tags = [hint.tag for hint in hints.hints]
    assert "odbior" not in tags and tags == ["zakup", "przekazanie"]
    assert all(hint.reason for hint in hints.hints)


def test_offer_llm_answer_is_filtered_to_catalog(catalog):
    data = {
        "hints": [
            {"tag": "maszyna_do_szycia", "reason": "Masz maszynę, ktoś może skrócić nogawki."},
            {"tag": "maszyna_do_szycia", "reason": "duplikat"},
            {"tag": "odbior", "reason": "już zaoferowane"},
            {"tag": "rower", "reason": "spoza katalogu"},
            {"tag": "szycie_podstawy", "reason": "  "},
        ]
    }
    hints = offer_hints("Szyję wieczorem", ["odbior"], catalog, complete=answer(data))
    assert hints.source == "llm"
    assert [(hint.tag, hint.type) for hint in hints.hints] == [("maszyna_do_szycia", CapabilityType.ITEM)]


def test_offer_nothing_left_to_suggest(catalog):
    hints = offer_hints("Idę na ksero", list(catalog.capabilities), catalog, "ksero", answer({"hints": []}))
    assert hints.hints == () and hints.source == "rules"


# --- LLM bez klucza ----------------------------------------------------------------------------


def test_llm_disabled_without_key(monkeypatch):
    monkeypatch.setattr(config, "ANTHROPIC_API_KEY", "")
    assert not llm.enabled()
    assert llm.complete_json("system", "tekst", {"type": "object"}) is None


def test_llm_timeout_falls_back_to_rules_without_retrying(monkeypatch):
    """Wolna sieć na scenie: jedna próba z krótkim limitem, potem ``None`` (reguły), bez wyjątku."""
    import sys
    import types

    calls: dict = {}

    class APIError(Exception):
        pass

    class Messages:
        def create(self, **kwargs):
            calls["requests"] = calls.get("requests", 0) + 1
            raise APIError("timeout")

    class Anthropic:
        def __init__(self, **kwargs):
            calls["client"] = kwargs
            self.messages = Messages()

    fake = types.SimpleNamespace(Anthropic=Anthropic, APIError=APIError)
    monkeypatch.setitem(sys.modules, "anthropic", fake)
    monkeypatch.setattr(config, "ANTHROPIC_API_KEY", "test-key")
    assert llm.complete_json("system", "tekst", {"type": "object"}) is None
    assert calls["client"]["timeout"] == config.LLM_TIMEOUT_SECONDS <= 6
    assert calls["client"]["max_retries"] == config.LLM_MAX_RETRIES == 0
    assert calls["requests"] == 1


def test_ai_package_does_not_touch_database_or_http():
    ai_dir = Path(__file__).resolve().parents[1] / "app" / "ai"
    for path in ai_dir.rglob("*.py"):
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if isinstance(node, ast.ImportFrom) and node.module:
                assert not node.module.startswith(("app.db", "app.api", "sqlite3", "fastapi")), path.name


# --- API ---------------------------------------------------------------------------------------


def test_api_need_draft_works_without_key(demo, monkeypatch):
    monkeypatch.setattr(config, "ANTHROPIC_API_KEY", "")
    response = demo.post(
        "/api/ai/need-draft", json={"text": "Wydrukuj notatki na ksero przed 11:30"}, headers=JULIA
    )
    assert response.status_code == 200
    body = response.json()
    assert body["source"] == "rules" and body["confirm_required"] is True
    draft = body["draft"]
    assert draft["required_tags"] == ["wydruk"] and draft["service_place_id"] == "ksero"
    assert draft["deadline_at"] == "2026-12-06T11:30:00+01:00"
    # Szkic przechodzi walidację POST /api/needs bez zmian.
    created = demo.post("/api/needs", json=draft, headers=JULIA)
    assert created.status_code == 201


def test_api_need_draft_uses_llm_when_enabled(demo, monkeypatch):
    monkeypatch.setattr(config, "ANTHROPIC_API_KEY", "test-key")
    monkeypatch.setattr(llm, "complete_json", answer({"variants": [LLM_OK]}))
    body = demo.post("/api/ai/need-draft", json={"text": "wydruk"}, headers=JULIA).json()
    assert body["source"] == "llm" and body["draft"]["title"] == "Odbiór wydruku z ksero"
    assert body["variants"][0]["draft"] == body["draft"] and body["variants"][0]["source"] == "llm"


def test_api_plan_hints(demo, monkeypatch):
    monkeypatch.setattr(config, "ANTHROPIC_API_KEY", "")
    body = demo.post(
        "/api/ai/plan-hints",
        json={"text": "Idę na ksero, potem na wydział", "preset_id": "ksero", "capability_tags": ["odbior"]},
        headers=TOMEK,
    ).json()
    assert body["source"] == "rules"
    assert [hint["tag"] for hint in body["hints"]] == ["przekazanie"]
    assert body["hints"][0]["label"] == "Przekazanie w publicznym punkcie"


def test_api_ai_requires_demo_user_and_text(demo):
    assert demo.post("/api/ai/need-draft", json={"text": "x"}).status_code == 401
    empty = demo.post("/api/ai/need-draft", json={"text": "  "}, headers=JULIA)
    assert empty.status_code == 400 and "text" in empty.json()["error"]["details"]["fields"]
    long = demo.post("/api/ai/plan-hints", json={"text": "a" * 301}, headers=TOMEK)
    assert long.status_code == 400


# --- AI-3: wyjaśnienia z walidatorem liczb ------------------------------------------------------


def _matches(demo, budget: int | None = None) -> dict:
    query = f"?extra_budget_minutes={budget}" if budget is not None else ""
    return demo.get(f"/api/plans/along_01/matches{query}", headers=TOMEK).json()


def test_explanation_without_llm_uses_engine_numbers(demo, monkeypatch):
    monkeypatch.setattr(config, "ANTHROPIC_API_KEY", "")
    body = demo.get("/api/ai/plans/along_01/explanation", headers=TOMEK).json()
    assert body["source"] == "engine" and body["estimated"] is True
    assert body["text"].startswith("Najlepsza paczka: 3 potrzeby (Adam, Michał, Julia), szacunkowo +6 min")
    limited = demo.get("/api/ai/plans/along_01/explanation?extra_budget_minutes=4", headers=TOMEK).json()
    assert "2 potrzeby" in limited["text"] and "Julia" in limited["text"]


def test_explanation_accepts_llm_text_that_uses_only_engine_facts(demo):
    text = "Możesz zabrać 3 potrzeby, szacunkowo +6 min przy limicie 8 min. Decyzja należy do Ciebie."
    result = explain(_matches(demo), answer({"text": text}))
    assert (result.source, result.text) == ("llm", text)


@pytest.mark.parametrize(
    "text",
    [
        "Szacunkowo +5 min dla 3 osób.",  # 5 nie wynika z silnika
        "Dodatkowe +6 min, 3 potrzeby.",  # minuty bez słowa „szacunkowo”
        "Szacunkowo +6 min i oszczędzasz czas innym.",  # zakazane twierdzenie
        "",
    ],
)
def test_explanation_rejects_invented_or_dishonest_llm_text(demo, text):
    result = explain(_matches(demo), answer({"text": text}))
    assert result.source == "engine"
    assert validate(result.text, result.facts) == []


def test_explanation_only_for_plan_host(demo):
    assert demo.get("/api/ai/plans/along_01/explanation", headers=JULIA).status_code == 403
    assert demo.get("/api/ai/plans/nope/explanation", headers=TOMEK).status_code == 404


# --- AI-4: „prawie pasuje” ---------------------------------------------------------------------

KASIA = as_user("u_kasia")


def test_similar_tags_come_from_table_or_shared_word():
    assert similar("zakupy", {"odbior", "ksero"}) == [("odbior", RELATED[frozenset({"zakupy", "odbior"})])]
    assert [tag for tag, _ in similar("nauka", {"nauka_razem"})] == ["nauka_razem"]
    assert similar("lutowanie", {"maszyna_do_szycia", "szycie"}) == []


def _shopping_need(demo) -> str:
    need = {
        "title": "Kupić baterię AA w sklepie",
        "required_tags": ["zakupy"],
        "allowed_modes": ["ALONG"],
        "service_place_id": "sklep",
        "handover_place_id": "wydzial",
        "earliest_at": "2026-12-06T10:00:00+01:00",
        "deadline_at": "2026-12-06T10:45:00+01:00",
        "service_minutes": 2,
    }
    created = demo.post("/api/needs", json=need, headers=KASIA)
    assert created.status_code == 201, created.json()
    return created.json()["need"]["id"]


def test_near_miss_is_listed_but_never_counts_as_match(demo):
    need_id = _shopping_need(demo)
    body = demo.get("/api/ai/plans/along_01/near-misses", headers=TOMEK).json()
    assert body["requires_agreement"] is True and body["counts_as_match"] is False
    [item] = [item for item in body["near_misses"] if item["need"]["id"] == need_id]
    assert item["missing_tags"] == ["zakupy"] and item["similar_tags"] == ["odbior"]
    assert "kto płaci" in item["reasons"][0]

    matches = _matches(demo)
    in_options = [
        need["id"] for option in [matches["best"], *matches["alternatives"]] for need in option["needs"]
    ]
    assert need_id not in in_options
    assert need_id not in [item["need"]["id"] for item in matches["rejected"]]
    for budget in (4, 8, 30):
        limited = _matches(demo, budget)
        options = [limited["best"], *limited["alternatives"]] if limited["best"] else limited["alternatives"]
        assert need_id not in [need["id"] for option in options for need in option["needs"]]


def test_seed_near_miss_is_only_michals_purchase_and_unrelated_tags_stay_hidden(demo):
    # Michał chce kupić, Tomek tylko odbiera opłacone: „wymaga uzgodnienia”, nie dopasowanie.
    near = demo.get("/api/ai/plans/along_01/near-misses", headers=TOMEK).json()["near_misses"]
    assert [item["need"]["id"] for item in near] == ["buy_01"]
    assert "buy_01" not in [item["need"]["id"] for item in _matches(demo)["rejected"]]
    # Lutownica Kasi nie jest „prawie” szyciem: nie pokazujemy jej Oli ani jako uzgodnienia.
    ola = as_user("u_ola")
    assert demo.get("/api/ai/plans/together_01/near-misses", headers=ola).json()["near_misses"] == []


def test_near_misses_only_for_plan_host(demo):
    assert demo.get("/api/ai/plans/along_01/near-misses", headers=JULIA).status_code == 403
    assert demo.get("/api/ai/plans/nope/near-misses", headers=TOMEK).status_code == 404


# --- Propozycje A/B/C (rada mentora) -------------------------------------------------------------


def _keys(drafts):
    return {
        (d.required_tags, d.allowed_modes, d.service_place_id, d.earliest_at, d.deadline_at) for d in drafts
    }


def test_rule_variants_are_distinct_and_first_matches_single_draft(catalog):
    text = "Muszę wydrukować notatki na ksero i oddać na wydziale przed 11:30, 5 min"
    variants = draft_variants(text, catalog, NOW)
    assert 1 < len(variants) <= 3 and len(_keys(variants)) == len(variants)
    assert variants[0] == draft_need(text, catalog, NOW)
    assert all(
        v.source == "rules" and v.earliest_at < v.deadline_at and v.deadline_at > NOW for v in variants
    )
    # Opis ma dwa rodzaje pomocy: warianty B i C biorą po jednym; termin z opisu („przed 11:30”) zostaje.
    assert [v.required_tags for v in variants] == [("przekazanie", "wydruk"), ("przekazanie",), ("wydruk",)]
    assert len({v.deadline_at for v in variants}) == 1


def test_explicit_day_is_kept_and_only_open_fields_vary(catalog):
    variants = draft_variants("Rozdarły mi się spodnie, chcę je zaszyć jutro od 18", catalog, NOW)
    assert {local(v.earliest_at) for v in variants} == {"2026-12-07 18:00"}
    assert [local(v.deadline_at) for v in variants] == ["2026-12-07 21:00", "2026-12-07 19:00"]


def test_unknown_text_variants_offer_each_mode(catalog):
    modes = [v.allowed_modes for v in draft_variants("hej", catalog, NOW)]
    assert modes[0] == (Mode.ALONG, Mode.TOGETHER) and len(modes) == 3


def test_llm_variants_are_validated_and_padded_by_rules(catalog):
    invented = dict(LLM_OK, required_tags=["teleportacja"], service_place_id="pokoj_212")
    variants = draft_variants("wydruk", catalog, NOW, answer({"variants": [LLM_OK, invented, LLM_OK]}))
    assert variants[0].source == "llm" and variants[0].service_place_id == "ksero"
    assert variants[1].required_tags == ("wydruk",) and variants[1].service_place_id in (None, "ksero")
    assert len(_keys(variants)) == len(variants) <= 3


def test_llm_failure_gives_rule_variants(catalog):
    variants = draft_variants("Wydrukuj mi notatki na ksero", catalog, NOW, answer(None))
    assert variants and all(v.source == "rules" for v in variants)


# --- Nawyki: „znowu wydruk?” (rada mentora) -----------------------------------------------------


def _print_need(demo, headers, title="Wydruk notatek na ksero"):
    need = {
        "title": title,
        "required_tags": ["wydruk"],
        "allowed_modes": ["ALONG"],
        "service_place_id": "ksero",
        "handover_place_id": "wydzial",
        "earliest_at": "2026-12-06T10:00:00+01:00",
        "deadline_at": "2026-12-06T11:30:00+01:00",
        "service_minutes": 3,
    }
    response = demo.post("/api/needs", json=need, headers=headers)
    assert response.status_code == 201, response.json()


def _need_habits(demo, headers) -> list[dict]:
    return [
        habit
        for habit in demo.get("/api/ai/habits", headers=headers).json()["habits"]
        if habit["kind"] == "need"
    ]


def test_habit_appears_after_three_similar_needs_and_only_for_their_author(demo):
    ola = as_user("u_ola")  # w seedzie Ola ma historię planów, ale żadnych potrzeb
    for _ in range(2):
        _print_need(demo, ola)
    assert _need_habits(demo, ola) == []
    _print_need(demo, ola, "Wydruk slajdów")
    assert demo.get("/api/ai/habits", headers=ola).json()["window_days"] == 7
    [habit] = _need_habits(demo, ola)
    assert habit["count"] == 3 and habit["plan"] is None
    assert habit["need"]["required_tags"] == ["wydruk"] and habit["need"]["service_place_id"] == "ksero"
    assert all(habit["need"]["requester"]["id"] == "u_julia" for habit in _need_habits(demo, JULIA))
    assert demo.get("/api/ai/habits").status_code == 401


def test_seed_history_gives_each_person_their_own_shortcuts(demo):
    """Historia seeda (zakończone wpisy) daje skróty liczone na żywo; progi i okno nadal działają."""

    def keys(user: str) -> set[tuple[str, int]]:
        found = demo.get("/api/ai/habits", headers=as_user(user)).json()["habits"]
        return {
            (habit["need"]["title"] if habit["need"] else habit["plan"]["action_tag"], habit["count"])
            for habit in found
        }

    assert keys("u_julia") == {("Odebrać gotowy, niepoufny wydruk z ksera", 3)}  # wpis sprzed 8 dni pominięty
    assert keys("u_tomek") == {("ksero", 3)}
    assert keys("u_ola") == {("szycie", 3)}
    assert keys("u_adam") == {("Odebrać opłaconą baterię 9V ze sklepu", 3)}  # szycie tylko 2 razy
    assert keys("u_michal") == {("Przekazać kopertę z Akademika na Wydział", 3)}  # nauka tylko 2 razy
    assert keys("u_kasia") == {("gotowanie", 3), ("Pożyczyć lutownicę na 30 min", 3)}
    assert demo.post("/api/demo/reset").json()["needs_open"] == 10  # historia nie jest otwarta


def test_habits_count_only_recent_entries_and_plans_by_activity():
    def need(i: int, tags=("wydruk",)) -> Need:
        return Need(
            f"n{i}",
            "u_julia",
            seed.COMMUNITY,
            "x",
            frozenset(tags),
            frozenset({Mode.ALONG}),
            "ksero",
            NOW,
            NOW,
            3,
        )

    old = NOW - timedelta(days=8)
    needs = [
        (need(1), NOW),
        (need(2), NOW),
        (need(3), old),
        (need(4, ()), NOW),
        (need(5, ()), NOW),
        (need(6, ()), NOW),
    ]
    assert habits(needs, [], NOW) == []  # stary wpis i potrzeby bez tagów się nie liczą

    def plan(i: int) -> Plan:
        return Plan(
            id=f"p{i}", host_id="u_tomek", community_id=seed.COMMUNITY, mode=Mode.ALONG, action_tag="ksero",
            title=f"Ksero {i}", created_at=NOW - timedelta(hours=i), start_at=NOW, base_end_at=NOW,
            accept_until=NOW, extra_budget_minutes=5, max_requests=1, max_cost_grosz=0,
            stops=(PlanStop("ksero", 0),),
        )  # fmt: skip

    [habit] = habits(needs, [plan(1), plan(2), plan(3)], NOW)
    assert (habit.kind, habit.key, habit.count) == ("plan", ("ksero",), 3)
    assert habit.plan.title == "Ksero 1"  # wzorem jest najnowszy plan
