"""Seed demo STYK: jawnie fikcyjne dane scenariuszy A (Along) i B (Together), FUSION_Concept §9.

Czas jest względny: ``T`` = chwila resetu (``clock.now()`` zaokrąglone w dół do minuty), więc demo
nie wygasa. Przy zegarze demo ``STYK_NOW=2026-12-06T10:00:00+01:00`` dane są identyczne z
``contract/fixtures`` (pilnuje tego tests/test_api_seed.py).

Seed zawiera wyłącznie dane wejściowe (konta, punkty, plany, potrzeby). Dopasowania, delty i trasy
liczy silnik na żywo; tu nie ma żadnego gotowego wyniku.
"""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timedelta

from app import clock
from app.ai import interests
from app.campus.data import CAMPUS_MAP
from app.db import projects, seed_bulk, store
from app.engine import cluster, fusion
from app.engine.graph import CampusGraph
from app.engine.model import (
    Capability,
    CapabilityType,
    Edge,
    Mode,
    Need,
    NeedStatus,
    Plan,
    PlanStop,
)

COMMUNITY = "kampus_demo"

USERS = (
    ("u_tomek", "Tomek"),
    ("u_julia", "Julia"),
    ("u_adam", "Adam"),
    ("u_michal", "Michał"),
    ("u_kasia", "Kasia"),
    ("u_ola", "Ola"),
)

# Punkty i piesze czasy przejść z mapy kampusu (scripts/campus_map.py: obrysy Igora, skala z OSM, A*).
# Punkty są publiczne (wejścia budynków); ich przypisanie do budynków jest przykładowe, odległości prawdziwe.

PLACES = tuple((p["id"], p["label"], p["x"], p["y"]) for p in CAMPUS_MAP["places"])

# Minuty pieszo między punktami: długość trasy A* wokół budynków / 80 m na minutę (szacunek, nie pomiar).
EDGES = tuple((r["from_place_id"], r["to_place_id"], r["travel_minutes"]) for r in CAMPUS_MAP["routes"])

# Tag rezultatu -> zdolność planu, która go umożliwia (§3.2).
TAG_REQUIREMENTS = (
    ("przekazanie", "odbior"),
    ("wydruk", "odbior"),
    ("zakupy", "zakup"),
    ("naprawa_odziezy", "maszyna_do_szycia"),
    ("nauka_gotowania", "gotowanie"),
    ("nauka", "nauka_razem"),
    # Fuzje zainteresowań (app/ai/interests.py): jawna tabela par, np. outdoor -> fotografia w plenerze.
    *interests.tag_requirements(),
)

ODBIOR = {
    "tag": "odbior",
    "type": "TASK",
    "label": "Odbiór i przekazanie drobnej rzeczy",
    "quantity": 3,
    "conditions": "Tylko rzeczy opłacone i niepoufne",
}
ZAKUP = {
    "tag": "zakup",
    "type": "TASK",
    "label": "Drobny zakup w zaakceptowanym sklepie",
    "quantity": 2,
    "conditions": "Kwota jawna, odmowa bez konsekwencji",
}
MASZYNA = {
    "tag": "maszyna_do_szycia",
    "type": "ITEM",
    "label": "Maszyna do szycia",
    "quantity": 1,
    "conditions": "Obsługa w obecności właściciela",
}
SZYCIE = {
    "tag": "szycie_podstawy",
    "type": "SKILL",
    "label": "Podstawy szycia",
    "quantity": 1,
    "conditions": "",
}
GOTOWANIE = {
    "tag": "nauka_gotowania",
    "type": "SKILL",
    "label": "Podstawy gotowania",
    "quantity": 1,
    "conditions": "",
}

PLENER = interests.PAIRS[0].capability  # fotografia + outdoor = „Fotografia w naturze”

PRESETS = (
    {
        "id": "ksero",
        "label": "Ksero",
        "mode": "ALONG",
        "title": "Idę na ksero, potem na wydział",
        "tags": ["odbior", "wydruk", "przekazanie"],
        "place_ids": ["akademik", "sklep", "ksero", "wydzial"],
        "capabilities": [ODBIOR],
    },
    {
        "id": "zakupy",
        "label": "Zakupy",
        "mode": "ALONG",
        "title": "Idę do sklepu",
        "tags": ["zakupy", "odbior"],
        "place_ids": ["akademik", "sklep"],
        "capabilities": [
            {
                "tag": "zakup",
                "type": "TASK",
                "label": "Drobny zakup w zaakceptowanym sklepie",
                "quantity": 2,
                "conditions": "Kwota jawna, odmowa bez konsekwencji",
            }
        ],
    },
    {
        "id": "wydzial",
        "label": "Do wydziału",
        "mode": "ALONG",
        "title": "Idę na wydział",
        "tags": ["przekazanie"],
        "place_ids": ["akademik", "wydzial"],
        "capabilities": [
            {
                "tag": "przekazanie",
                "type": "TASK",
                "label": "Przekazanie w publicznym punkcie",
                "quantity": 3,
                "conditions": "",
            }
        ],
    },
    {
        "id": "szycie",
        "label": "Szycie",
        "mode": "TOGETHER",
        "title": "Przerabiam ubrania",
        "tags": ["szycie", "naprawa_odziezy"],
        "place_ids": ["pracownia"],
        "capabilities": [MASZYNA, SZYCIE],
    },
    {
        "id": "gotowanie",
        "label": "Gotowanie",
        "mode": "TOGETHER",
        "title": "Gotuję obiad",
        "tags": ["gotowanie", "nauka_gotowania"],
        "place_ids": ["kuchnia"],
        "capabilities": [GOTOWANIE],
    },
    {
        "id": "nauka",
        "label": "Nauka",
        "mode": "TOGETHER",
        "title": "Uczę się w pracowni",
        "tags": ["nauka"],
        "place_ids": ["pracownia"],
        "capabilities": [
            {"tag": "nauka_razem", "type": "SKILL", "label": "Wspólna nauka", "quantity": 2, "conditions": ""}
        ],
    },
)

# Plany: minuty względem T. accept_until = min(created_at + ttl, start_at), §4.5.
PLANS = (
    {
        "id": "along_01",
        "host_id": "u_tomek",
        "mode": "ALONG",
        "action_tag": "ksero",
        "title": "Idę na ksero, potem na wydział",
        "start": 15,
        "base_end": None,  # Along: start + trasa bazowa z grafu kampusu, jak przy POST /api/plans
        "ttl": 15,
        "extra_budget_minutes": 8,
        "max_requests": 3,
        "place_ids": ["akademik", "sklep", "ksero", "wydzial"],
        "capabilities": [ODBIOR],
        "conditions": [
            "Spotkanie tylko w miejscu publicznym",
            "Bez wykładania pieniędzy (rzeczy opłacone wcześniej)",
            "Bez dokumentów poufnych, kodów i haseł",
        ],
    },
    {
        "id": "together_01",
        "host_id": "u_ola",
        "mode": "TOGETHER",
        "action_tag": "szycie",
        "title": "Przerabiam ubrania",
        "start": 8 * 60,
        "base_end": 8 * 60 + 45,
        "ttl": 7 * 60 + 45,
        "extra_budget_minutes": 15,
        "max_requests": 2,
        "place_ids": ["pracownia"],
        "capabilities": [MASZYNA, SZYCIE],
        "conditions": [
            "Maszyna zostaje pod kontrolą właściciela",
            "Materiały i nici przynosisz sam(a)",
            "Miejsce publiczne",
        ],
    },
    # Role Switch (§5, §9): Julia gotuje jutro obiad i może nauczyć tego innych. Silnik pokaże to Oli
    # i Julii jako kolejną fuzję tylko po ich zakończonej fuzji i obustronnej zgodzie (T12).
    {
        "id": "together_cook_01",
        "host_id": "u_julia",
        "mode": "TOGETHER",
        "action_tag": "gotowanie",
        "title": "Gotuję tani obiad",
        "start": 27 * 60,
        "base_end": 27 * 60 + 45,
        "ttl": 26 * 60 + 30,
        "extra_budget_minutes": 20,
        "max_requests": 1,
        "place_ids": ["kuchnia"],
        "capabilities": [GOTOWANIE],
        "conditions": [
            "Składniki na własną porcję przynosisz sam(a)",
            "Kuchnia wspólna akademika",
        ],
    },
    # „Idę do Żabki, mogę komuś coś kupić” (Along, zakładka Fuzje → Po drodze): Kasia i tak idzie przez
    # Żabkę na wydział. Michał od rana potrzebuje baterii AA (buy_01), a Tomek ich nie kupi (tylko odbiór),
    # więc silnik dopasuje je dopiero tutaj. Kwoty jawne, rozliczenie poza aplikacją, demo bez płatności.
    {
        "id": "along_zabka_01",
        "host_id": "u_kasia",
        "mode": "ALONG",
        "action_tag": "zakupy",
        "title": "Idę do Żabki, potem na wydział",
        "start": 30,
        "base_end": None,
        "ttl": 30,
        "extra_budget_minutes": 6,
        "max_requests": 2,
        "max_cost_grosz": 3000,
        "place_ids": ["akademik", "sklep", "wydzial"],
        "capabilities": [ZAKUP],
        "conditions": [
            "Drobne zakupy do 30 zł, kwota jawna przed zakupem",
            "Rozliczenie poza aplikacją, odmowa bez konsekwencji",
            "Przekazanie tylko w miejscu publicznym",
        ],
    },
    # Fuzja zainteresowań: Kasia i tak idzie fotografować w plener (16:00–17:00), a Adam chce wyjść
    # na dwór. Para fotografia + outdoor z app/ai/interests.py; wykonalność liczy silnik jak w Together.
    {
        "id": "together_photo_01",
        "host_id": "u_kasia",
        "mode": "TOGETHER",
        "action_tag": "fotografia",
        "title": "Fotografuję w plenerze",
        "start": 6 * 60,
        "base_end": 7 * 60,
        "ttl": 5 * 60 + 45,
        "extra_budget_minutes": 30,
        "max_requests": 2,
        "place_ids": ["b33"],
        "capabilities": [PLENER],
        "conditions": [
            "Tylko miejsca publiczne",
            "Zdjęcia innych osób wyłącznie za ich zgodą",
        ],
    },
)


def _need(need_id, requester, title, tags, modes, place, handover, earliest, deadline, minutes) -> dict:
    return {
        "id": need_id,
        "requester_id": requester,
        "title": title,
        "required_tags": tags,
        "allowed_modes": modes,
        "service_place_id": place,
        "handover_place_id": handover,
        "earliest": earliest,
        "deadline": deadline,
        "service_minutes": minutes,
    }


NEEDS = (
    # Scenariusz A: drobne rzeczy po drodze Tomka (T = publikacja planu).
    _need("print_01", "u_julia", "Odebrać gotowy, niepoufny wydruk z ksera", ["odbior", "wydruk"],
          ["ALONG"], "ksero", "wydzial", 0, 45, 2),
    _need("battery_01", "u_adam", "Odebrać opłaconą baterię 9V ze sklepu", ["odbior"],
          ["ALONG"], "sklep", "wydzial", 0, 45, 2),
    _need("handover_01", "u_michal", "Przekazać kopertę z Akademika na Wydział", ["przekazanie"],
          ["ALONG"], "akademik", "wydzial", 0, 45, 2),
    _need("parcel_01", "u_kasia", "Odebrać paczkę z punktu odbioru", ["odbior"],
          ["ALONG"], "paczkomat", "wydzial", 0, 60, 2),
    # Scenariusz B: szycie u Oli wieczorem.
    _need("pants_01", "u_julia", "Chcę naprawić spodnie", ["naprawa_odziezy"],
          ["TOGETHER"], "pracownia", None, 8 * 60 + 45, 9 * 60, 10),
    _need("pocket_01", "u_adam", "Chcę zaszyć kieszeń", ["naprawa_odziezy"],
          ["TOGETHER"], "pracownia", None, 8 * 60 + 55, 9 * 60, 5),
    # „Prawie pasuje” (AI-4): Tomek tylko odbiera rzeczy opłacone, a Michał chce coś kupić. Silnik tego
    # nie dopasuje (inny tag), ale gospodarz widzi to osobno jako „wymaga uzgodnienia”.
    _need("buy_01", "u_michal", "Kupić baterie AA w Żabce", ["zakupy"],
          ["ALONG"], "sklep", "wydzial", 0, 45, 3),
    # Role Switch: Ola chce się nauczyć taniego posiłku (jutro 13:00–14:30), pasuje do gotowania Julii.
    _need("cook_need_01", "u_ola", "Chcę nauczyć się taniego posiłku", ["nauka_gotowania"],
          ["TOGETHER"], "kuchnia", None, 27 * 60, 28 * 60 + 30, 20),
    # Fuzja zainteresowań: Adam lubi naturę i chce wyjść na dwór, pasuje do pleneru Kasi.
    _need("outdoor_01", "u_adam", "Chcę wyjść na dwór i pobyć w zieleni", ["outdoor"],
          ["TOGETHER"], "b33", None, 6 * 60, 8 * 60, 30),
    # Brak pasującego planu: stan oczekiwania, nie sztuczny match (§4.1).
    _need("need_lutownica", "u_kasia", "Pożyczyć lutownicę na 30 min", ["lutowanie"],
          ["TOGETHER"], "pracownia", None, 0, 4 * 60, 30),
)  # fmt: skip

# Historia z ostatnich dni pod „Znowu to samo?” (app/ai/habits.py): wpisy już ZAKOŃCZONE, więc silnik
# ich nie dopasowuje, a liczniki resetu (OPEN) się nie zmieniają. Nawyk = co najmniej 3 takie same wpisy
# w 7 dniach, liczony na żywo z tych danych. Kilka grup celowo nie przekracza progu albo okna,
# żeby było widać, że skrót nie pojawia się zawsze. Wszystko fikcyjne.
DAY = 24 * 60


def _past_need(need_id, requester, title, tags, modes, place, handover, days_ago, hour, minutes) -> dict:
    created = -days_ago * DAY + (hour - 10) * 60  # T to 10:00 w demo
    need = _need(need_id, requester, title, tags, modes, place, handover, created, created + 60, minutes)
    return {**need, "created": created, "status": "COMPLETED"}


HISTORY_NEEDS = (
    # Julia drukuje notatki na zajęcia: z dzisiejszym print_01 to 3 razy w tygodniu.
    _past_need("h_print_1", "u_julia", "Odebrać wydruk notatek z ksera", ["odbior", "wydruk"],
               ["ALONG"], "ksero", "wydzial", 5, 9, 2),
    _past_need("h_print_2", "u_julia", "Odebrać wydruk z ksera przed ćwiczeniami", ["odbior", "wydruk"],
               ["ALONG"], "ksero", "wydzial", 2, 9, 2),
    # Ten jest sprzed 8 dni: poza oknem, nie liczy się.
    _past_need("h_print_old", "u_julia", "Odebrać wydruk z ksera", ["odbior", "wydruk"],
               ["ALONG"], "ksero", "wydzial", 8, 9, 2),
    # Adam zamawia drobiazgi: z dzisiejszą baterią to 3 odbiory.
    _past_need("h_pickup_1", "u_adam", "Odebrać opłacony kabel USB ze sklepu", ["odbior"],
               ["ALONG"], "sklep", "wydzial", 4, 12, 2),
    _past_need("h_pickup_2", "u_adam", "Odebrać paczkę z punktu odbioru", ["odbior"],
               ["ALONG"], "paczkomat", "wydzial", 1, 14, 2),
    # Adam szył raz wcześniej: z dzisiejszą kieszenią to tylko 2, więc bez skrótu.
    _past_need("h_sew_adam", "u_adam", "Przyszyć guzik", ["naprawa_odziezy"],
               ["TOGETHER"], "pracownia", None, 3, 19, 5),
    # Michał co chwilę coś przekazuje na Wydział.
    _past_need("h_handover_1", "u_michal", "Przekazać podpisany wniosek na Wydział", ["przekazanie"],
               ["ALONG"], "akademik", "wydzial", 6, 8, 2),
    _past_need("h_handover_2", "u_michal", "Przekazać pendrive z projektem na Wydział", ["przekazanie"],
               ["ALONG"], "akademik", "wydzial", 3, 8, 2),
    # Kasia regularnie potrzebuje lutownicy (z dzisiejszą prośbą 3 razy).
    _past_need("h_solder_1", "u_kasia", "Pożyczyć lutownicę do projektu", ["lutowanie"],
               ["TOGETHER"], "pracownia", None, 6, 17, 30),
    _past_need("h_solder_2", "u_kasia", "Polutować złącze w czujniku", ["lutowanie"],
               ["TOGETHER"], "pracownia", None, 2, 17, 20),
)  # fmt: skip


def _past_plan(plan_id, host, preset_id, days_ago, hour, duration) -> dict:
    preset = next(item for item in PRESETS if item["id"] == preset_id)
    start = -days_ago * DAY + (hour - 10) * 60
    return {
        "id": plan_id,
        "host_id": host,
        "mode": preset["mode"],
        "action_tag": preset_id,
        "title": preset["title"],
        "created": start - 15,
        "start": start,
        "base_end": start + duration,
        "ttl": 15,
        "extra_budget_minutes": 8,
        "max_requests": 2,
        "place_ids": preset["place_ids"],
        "capabilities": preset["capabilities"],
        "conditions": ["Miejsce publiczne"],
        "status": "COMPLETED",
    }


HISTORY_PLANS = (
    # Tomek codziennie rano: akademik, ksero, wydział (z dzisiejszym along_01 to 3).
    _past_plan("h_tomek_1", "u_tomek", "ksero", 4, 9, 18),
    _past_plan("h_tomek_2", "u_tomek", "ksero", 2, 9, 18),
    # Ola szyje wieczorami (z dzisiejszym together_01 to 3).
    _past_plan("h_ola_1", "u_ola", "szycie", 5, 18, 45),
    _past_plan("h_ola_2", "u_ola", "szycie", 1, 18, 45),
    # Kasia gotuje obiad w kuchni wspólnej 3 razy w tygodniu.
    _past_plan("h_kasia_1", "u_kasia", "gotowanie", 6, 13, 60),
    _past_plan("h_kasia_2", "u_kasia", "gotowanie", 4, 13, 60),
    _past_plan("h_kasia_3", "u_kasia", "gotowanie", 1, 13, 60),
    # Michał uczy się w pracowni, ale dopiero 2 razy: bez skrótu.
    _past_plan("h_michal_1", "u_michal", "nauka", 5, 16, 90),
    _past_plan("h_michal_2", "u_michal", "nauka", 2, 16, 90),
)

# Projekty (P1, §3.4): trzy kategorie na start, punkty spotkań tylko publiczne. ``created`` w minutach od T.
PROJECTS = (
    {
        "id": "proj_cad_01",
        "owner_id": "u_adam",
        "category": "cad",
        "title": "Uchwyt na telefon do roweru, druk 3D",
        "description": "Mam pierwszy model w FreeCAD, ale mocowanie pęka na zakrętach. Szukam kogoś, kto"
        " pomoże poprawić konstrukcję i ustawienia druku.",
        "looking_for": ["FreeCAD lub Fusion 360", "Druk 3D"],
        "spots": 1,
        "weekly_hours": 2,
        "place_id": "pracownia",
        "created": -26 * 60,
    },
    {
        "id": "proj_prog_01",
        "owner_id": "u_kasia",
        "category": "programowanie",
        "title": "Grafik pralni w akademiku",
        "description": "Prosta strona, na której widać wolne pralki i można zapisać się na godzinę. Mam szkic"
        " ekranów, brakuje mi osoby od frontu i kogoś do testów.",
        "looking_for": ["React lub HTML/CSS", "Testowanie"],
        "spots": 2,
        "weekly_hours": 3,
        "place_id": "kuchnia",
        "created": -5 * 60,
    },
    {
        "id": "proj_elek_01",
        "owner_id": "u_michal",
        "category": "elektronika",
        "title": "Czujnik wilgotności do kwiatów na Arduino",
        "description": "Płytka i czujnik już są. Chcę, żeby dioda świeciła, gdy ziemia jest sucha. Szukam"
        " kogoś, kto pokaże lutowanie i pomoże z kodem.",
        "looking_for": ["Lutowanie", "Arduino / C++"],
        "spots": 1,
        "weekly_hours": 2,
        "place_id": "pracownia",
        "created": -50 * 60,
    },
)

# Julia zgłosiła się do projektu Kasi, żeby autorka miała co rozpatrzyć na demo.
PROJECT_REQUESTS = (
    {
        "id": "req_01",
        "project_id": "proj_prog_01",
        "user_id": "u_julia",
        "message": "Robiłam strony na zajęciach, chętnie wezmę ekran zapisu.",
        "skills": ["React lub HTML/CSS"],
        "created": -90,
    },
)

# Kolejność kasowania: najpierw tabele zależne.
TABLES = (
    "project_requests",
    "projects",
    "auth_sessions",
    "auth_identities",
    "follow_up_consents",
    "reservations",
    "assignments",
    "fusions",
    "capabilities",
    "plan_stops",
    "needs",
    "plans",
    "presets",
    "tag_requirements",
    "blocks",
    "edges",
    "places",
    "users",
)


def seed_time(now: datetime | None = None) -> datetime:
    """T seeda: aktualny czas aplikacji bez sekund."""
    return (now or clock.now()).replace(second=0, microsecond=0)


def reset(conn: sqlite3.Connection, t: datetime) -> None:
    """Czyści dane i wgrywa seed względem ``t``. Wywołuj wewnątrz ``db.transaction``."""
    for table in TABLES:
        conn.execute(f"DELETE FROM {table}")  # noqa: S608 - stała lista tabel

    def at(minutes: int) -> str:
        return clock.to_iso(t + timedelta(minutes=minutes))

    conn.executemany(
        "INSERT INTO users (id, display_name, community_id) VALUES (?, ?, ?)",
        [(uid, name, COMMUNITY) for uid, name in USERS],
    )
    conn.executemany(
        "INSERT INTO places (id, community_id, label, public_zone, x, y) VALUES (?, ?, ?, 1, ?, ?)",
        [(pid, COMMUNITY, label, x, y) for pid, label, x, y in PLACES],
    )
    conn.executemany("INSERT INTO edges (from_place_id, to_place_id, travel_minutes) VALUES (?, ?, ?)", EDGES)
    conn.executemany(
        "INSERT INTO tag_requirements (result_tag, capability_tag) VALUES (?, ?)", TAG_REQUIREMENTS
    )
    conn.executemany(
        "INSERT INTO presets (id, sort_order, label, mode, title, tags, place_ids, capabilities)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [
            (
                p["id"],
                index,
                p["label"],
                p["mode"],
                p["title"],
                json.dumps(p["tags"]),
                json.dumps(p["place_ids"]),
                json.dumps(p["capabilities"], ensure_ascii=False),
            )
            for index, p in enumerate(PRESETS)
        ],
    )
    graph = CampusGraph(Edge(a, b, minutes) for a, b, minutes in EDGES)
    for plan in (*PLANS, *HISTORY_PLANS):
        base_end = plan["base_end"]
        if base_end is None:
            base_end = plan["start"] + graph.route_minutes(plan["place_ids"])
        conn.execute(
            "INSERT INTO plans (id, host_id, community_id, mode, action_tag, title, created_at, start_at,"
            " base_end_at, accept_until, extra_budget_minutes, max_requests, max_cost_grosz, conditions,"
            " status)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                plan["id"],
                plan["host_id"],
                COMMUNITY,
                plan["mode"],
                plan["action_tag"],
                plan["title"],
                at(plan.get("created", 0)),
                at(plan["start"]),
                at(base_end),
                at(min(plan.get("created", 0) + plan["ttl"], plan["start"])),
                plan["extra_budget_minutes"],
                plan["max_requests"],
                plan.get("max_cost_grosz", 0),
                json.dumps(plan["conditions"], ensure_ascii=False),
                plan.get("status", "OPEN"),
            ),
        )
        conn.executemany(
            "INSERT INTO plan_stops (plan_id, place_id, order_index) VALUES (?, ?, ?)",
            [(plan["id"], place, index) for index, place in enumerate(plan["place_ids"])],
        )
        conn.executemany(
            "INSERT INTO capabilities (plan_id, tag, type, label, quantity, conditions)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            [
                (plan["id"], c["tag"], c["type"], c["label"], c["quantity"], c["conditions"])
                for c in plan["capabilities"]
            ],
        )
    conn.executemany(
        "INSERT INTO needs (id, requester_id, community_id, title, required_tags, allowed_modes,"
        " service_place_id, handover_place_id, earliest_at, deadline_at, service_minutes, created_at, status)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            (
                n["id"],
                n["requester_id"],
                COMMUNITY,
                n["title"],
                json.dumps(n["required_tags"]),
                json.dumps(n["allowed_modes"]),
                n["service_place_id"],
                n["handover_place_id"],
                at(n["earliest"]),
                at(n["deadline"]),
                n["service_minutes"],
                at(n.get("created", 0)),
                n.get("status", "OPEN"),
            )
            for n in (*NEEDS, *HISTORY_NEEDS)
        ],
    )
    for project in PROJECTS:
        projects.insert(conn, {**project, "community_id": COMMUNITY, "created_at": at(project["created"])})
    for request in PROJECT_REQUESTS:
        projects.insert_request(conn, {**request, "created_at": at(request["created"])})


PROJECTS_SHOWCASE = (
    {
        "id": "proj_cad_02",
        "owner_id": "u_adam",
        "category": "cad",
        "title": "Uchwyt do kamery na drona wyścigowego (TPU + żywica)",
        "description": (
            "Projektujemy lekki tłumiący drgania uchwyt pod GoPro/O3. "
            "Mamy wymiary ramy i dostęp do drukarki żywicznej."
        ),
        "looking_for": ["Fusion 360 / SolidWorks", "Druk 3D"],
        "spots": 2,
        "weekly_hours": 3,
        "place_id": "pracownia",
        "created": -240,
    },
    {
        "id": "proj_prog_02",
        "owner_id": "u_ola",
        "category": "programowanie",
        "title": "Wtyczka do planu zajęć z mapą wolnych sal na kampusie",
        "description": (
            "Mała aplikacja webowa dla studentów: pokazuje puste sale między wykładami "
            "na podstawie publicznego rozkładu."
        ),
        "looking_for": ["React lub HTML/CSS", "Python / FastAPI"],
        "spots": 3,
        "weekly_hours": 5,
        "place_id": "b19",
        "created": -180,
    },
    {
        "id": "proj_elek_02",
        "owner_id": "u_michal",
        "category": "elektronika",
        "title": "Stacja pogodowa LoRaWAN na dach akademika",
        "description": (
            "Czujniki BME280, panel solarny 5 V i wysyłka pakietów co 15 min "
            "do bramki na Wydziale Elektrycznym."
        ),
        "looking_for": ["ESP32 / firmware C", "KiCad / PCB"],
        "spots": 2,
        "weekly_hours": 4,
        "place_id": "b26",
        "created": -140,
    },
    {
        "id": "proj_cad_03",
        "owner_id": "u_kasia",
        "category": "cad",
        "title": "Organizer modułowy na komponenty SMD i śrubki M3",
        "description": "Kasetki zatrzaskowe do szuflady koła naukowego, szybki wydruk bez podpór.",
        "looking_for": ["Fusion 360 / SolidWorks", "Druk 3D"],
        "spots": 1,
        "weekly_hours": 2,
        "place_id": "b08",
        "created": -110,
    },
)


def _route_base_end(graph: CampusGraph, start_at: datetime, stops: tuple[PlanStop, ...]) -> datetime:
    ordered = sorted(stops, key=lambda s: s.order_index)
    minutes = sum(s.base_service_minutes for s in ordered)
    for left, right in zip(ordered, ordered[1:], strict=False):
        hop = graph.minutes(left.place_id, right.place_id)
        if hop is None:
            raise ValueError(f"Brak ścieżki w grafie: {left.place_id} -> {right.place_id}")
        minutes += hop
    return start_at + timedelta(minutes=minutes)


def _schedule_json(steps) -> str:
    return json.dumps(
        [
            {
                "kind": s.kind.value,
                "place_id": s.place_id,
                "start_at": clock.to_iso(s.start_at),
                "end_at": clock.to_iso(s.end_at),
                "label": s.label,
                "need_ids": list(s.need_ids),
            }
            for s in steps
        ],
        ensure_ascii=False,
    )


def _seed_engine_assignment(
    conn: sqlite3.Connection,
    graph: CampusGraph,
    plan_id: str,
    need_id: str,
    *,
    fusion_id: str,
    asg_id: str,
    created_at: str,
    confirm: bool = False,
    res_id: str | None = None,
    waiting_for: str = "requester",
) -> None:
    """Buduje fuzję na żywo przez Fusion Engine i zapisuje ją jako oczekującą albo potwierdzoną.

    ``waiting_for`` (tylko bez ``confirm``): czyja zgoda jeszcze brakuje: ``requester`` (gospodarz już
    się zgodził), ``host`` (potrzebujący już się zgodził) albo ``both`` (świeża propozycja).
    """
    host_ok = confirm or waiting_for == "requester"
    requester_ok = confirm or waiting_for == "host"
    if confirm:
        status = "CONFIRMED"
    elif host_ok or requester_ok:
        status = "PARTIALLY_ACCEPTED"
    else:
        status = "PROPOSED"
    world = store.load_world(conn, COMMUNITY)
    plan = store.get_plan(conn, plan_id)
    need = store.get_need(conn, need_id)
    if plan is None or need is None:
        raise ValueError(f"Brak planu {plan_id} lub potrzeby {need_id} w seedzie showcase.")
    builder = cluster.builder_for(plan, graph)
    evaluation = cluster.evaluate(plan, [need], world, builder)
    option = evaluation.option
    if option is None or evaluation.violations:
        raise ValueError(f"Showcase fuzja {plan_id}+{need_id} niewykonalna: {evaluation.violations}")
    shares = fusion.split_delta(plan, [need], world, option, builder)
    start_at, end_at = fusion.need_window(option, need.id)
    store.insert_fusion(
        conn,
        {
            "id": fusion_id,
            "plan_id": plan.id,
            "plan_version": plan.version,
            "delta_minutes": option.delta_minutes,
            "proposed_schedule": _schedule_json(option.steps),
            "status": "PROPOSED",
            "created_at": created_at,
        },
    )
    store.insert_assignment(
        conn,
        {
            "id": asg_id,
            "fusion_id": fusion_id,
            "plan_id": plan.id,
            "need_id": need.id,
            "need_version": need.version,
            "status": status,
            "host_decision": "ACCEPTED" if host_ok else "PENDING",
            "requester_decision": "ACCEPTED" if requester_ok else "PENDING",
            "proposed_start_at": clock.to_iso(start_at),
            "proposed_end_at": clock.to_iso(end_at),
            "extra_minutes": shares[need.id],
            "estimated_cost_grosz": need.estimated_cost_grosz,
            "version": 2 if confirm else 1,
        },
    )
    if confirm:
        if not res_id:
            raise ValueError("Potwierdzone przypisanie showcase wymaga res_id.")
        store.insert_reservation(
            conn,
            {
                "id": res_id,
                "plan_id": plan.id,
                "need_id": need.id,
                "assignment_id": asg_id,
                "start_at": clock.to_iso(start_at),
                "end_at": clock.to_iso(end_at),
                "extra_minutes": shares[need.id],
                "cost_grosz": need.estimated_cost_grosz,
            },
        )
        store.set_need_status(conn, need.id, NeedStatus.RESERVED.value)
    store.set_fusion_status(conn, fusion_id)


def reset_showcase(conn: sqlite3.Connection, t: datetime) -> None:
    """Bogaty seed kampusu: bazowe scenariusze A/B + żywe fuzje, historia, Role Switch i projekty."""
    reset(conn, t)
    graph = store.load_graph(conn)

    def at_dt(minutes: int) -> datetime:
        return t + timedelta(minutes=minutes)

    def at(minutes: int) -> str:
        return clock.to_iso(at_dt(minutes))

    # 1. Dodatkowe plany z różnych budynków kampusu (w tym popołudniowy plan Tomka dla Role Switch).
    showcase_plans = (
        Plan(
            id="show_plan_adam_math",
            host_id="u_adam",
            community_id=COMMUNITY,
            mode=Mode.TOGETHER,
            action_tag="nauka",
            title="Powtórka analizy i algebry w Bibliotece (B19)",
            created_at=at_dt(-35),
            start_at=at_dt(100),
            base_end_at=at_dt(130),
            accept_until=at_dt(90),
            extra_budget_minutes=30,
            max_requests=2,
            max_cost_grosz=0,
            stops=(PlanStop("b19", 0, 30),),
            capabilities=(
                Capability(
                    tag="nauka_razem",
                    type=CapabilityType.SKILL,
                    quantity=2,
                    label="Wspólna nauka matematyki i algorytmów",
                    conditions="Cicha strefa 2. piętro",
                ),
            ),
            conditions=("Cicha strefa na 2. piętrze", "Zabierz notatki z wykładu"),
        ),
        Plan(
            id="show_plan_kasia_shop",
            host_id="u_kasia",
            community_id=COMMUNITY,
            mode=Mode.ALONG,
            action_tag="zakupy",
            title="Obiad na Łużyckiej, sklep i powrót przez Mrowisko",
            created_at=at_dt(-30),
            start_at=at_dt(120),
            base_end_at=_route_base_end(
                graph,
                at_dt(120),
                (
                    PlanStop("b28", 0, 5),
                    PlanStop("sklep", 1, 3),
                    PlanStop("b41", 2, 0),
                    PlanStop("akademik", 3, 0),
                ),
            ),
            accept_until=at_dt(105),
            extra_budget_minutes=15,
            max_requests=3,
            max_cost_grosz=4000,
            stops=(
                PlanStop("b28", 0, 5),
                PlanStop("sklep", 1, 3),
                PlanStop("b41", 2, 0),
                PlanStop("akademik", 3, 0),
            ),
            capabilities=(
                Capability(
                    tag="zakup",
                    type=CapabilityType.TASK,
                    quantity=3,
                    label="Drobny zakup w sklepie po drodze",
                    conditions="Rzeczy mieszczące się w plecaku",
                ),
            ),
            allowed_detour_place_ids=frozenset({"paczkomat", "ksero"}),
            conditions=("Drobne zakupy spożywcze / papiernicze", "Zwrot BLIK przy odbiorze"),
        ),
        Plan(
            id="show_plan_michal_walk",
            host_id="u_michal",
            community_id=COMMUNITY,
            mode=Mode.ALONG,
            action_tag="wydzial",
            title="Z Karlika (B40) przez CNT (B08) na Elektryczny (B26)",
            created_at=at_dt(-25),
            start_at=at_dt(90),
            base_end_at=_route_base_end(
                graph,
                at_dt(90),
                (PlanStop("b40", 0, 0), PlanStop("b08", 1, 2), PlanStop("b26", 2, 0)),
            ),
            accept_until=at_dt(80),
            extra_budget_minutes=12,
            max_requests=2,
            max_cost_grosz=0,
            stops=(PlanStop("b40", 0, 0), PlanStop("b08", 1, 2), PlanStop("b26", 2, 0)),
            capabilities=(
                Capability(
                    tag="przekazanie",
                    type=CapabilityType.TASK,
                    quantity=2,
                    label="Przekazanie paczki lub materiałów między budynkami",
                    conditions="Publiczne wejście przy portierni",
                ),
            ),
            allowed_detour_place_ids=frozenset({"paczkomat", "b19"}),
            conditions=("Tylko rzeczy opłacone i niewielkie",),
        ),
        Plan(
            id="show_plan_tomek_cnt",
            host_id="u_tomek",
            community_id=COMMUNITY,
            mode=Mode.ALONG,
            action_tag="wydzial",
            title="Popołudnie: z Biblioteki (B19) do CNT (B08) i akademika",
            created_at=at_dt(-20),
            start_at=at_dt(250),
            base_end_at=_route_base_end(
                graph,
                at_dt(250),
                (PlanStop("b19", 0, 0), PlanStop("b08", 1, 2), PlanStop("akademik", 2, 0)),
            ),
            accept_until=at_dt(235),
            extra_budget_minutes=10,
            max_requests=2,
            max_cost_grosz=0,
            stops=(PlanStop("b19", 0, 0), PlanStop("b08", 1, 2), PlanStop("akademik", 2, 0)),
            capabilities=(
                Capability(
                    tag="przekazanie",
                    type=CapabilityType.TASK,
                    quantity=2,
                    label="Przekazanie notatek lub sprzętu po drodze",
                    conditions="Tylko lekkie rzeczy",
                ),
                Capability(
                    tag="odbior",
                    type=CapabilityType.TASK,
                    quantity=1,
                    label="Odbiór opłaconej rzeczy z punktu publicznego",
                    conditions="Kod / potwierdzenie przed wyjściem",
                ),
            ),
            allowed_detour_place_ids=frozenset({"ksero"}),
            conditions=("Bez noszenia ciężkich paczek",),
        ),
    )
    for plan in showcase_plans:
        store.insert_plan(conn, plan)

    # 2. Aktywne potrzeby dopasowane do planu Adama, Kasi, Michała i Tomka.
    showcase_needs = (
        Need(
            id="show_need_tomek_math",
            requester_id="u_tomek",
            community_id=COMMUNITY,
            title="Powtórka całek i szeregów przed kolokwium",
            required_tags=frozenset({"nauka_razem"}),
            allowed_modes=frozenset({Mode.TOGETHER}),
            service_place_id="b19",
            earliest_at=at_dt(90),
            deadline_at=at_dt(240),
            service_minutes=20,
        ),
        Need(
            id="show_need_ola_math",
            requester_id="u_ola",
            community_id=COMMUNITY,
            title="Przerobienie 3 zadań z algebry liniowej",
            required_tags=frozenset({"nauka_razem"}),
            allowed_modes=frozenset({Mode.TOGETHER}),
            service_place_id="b19",
            earliest_at=at_dt(90),
            deadline_at=at_dt(240),
            service_minutes=20,
        ),
        Need(
            id="show_need_tomek_shop",
            requester_id="u_tomek",
            community_id=COMMUNITY,
            title="Marker do tablicy i 2 zeszyty A4 ze sklepu",
            required_tags=frozenset({"zakup"}),
            allowed_modes=frozenset({Mode.ALONG}),
            service_place_id="sklep",
            handover_place_id="akademik",
            earliest_at=at_dt(115),
            deadline_at=at_dt(220),
            service_minutes=3,
            estimated_cost_grosz=1190,
            max_cost_grosz=1500,
        ),
        Need(
            id="show_need_julia_shop",
            requester_id="u_julia",
            community_id=COMMUNITY,
            title="Woda mineralna i batony na laborki",
            required_tags=frozenset({"zakup"}),
            allowed_modes=frozenset({Mode.ALONG}),
            service_place_id="sklep",
            handover_place_id="b41",
            earliest_at=at_dt(115),
            deadline_at=at_dt(220),
            service_minutes=3,
            estimated_cost_grosz=750,
            max_cost_grosz=1000,
        ),
        Need(
            id="show_need_adam_cnt",
            requester_id="u_adam",
            community_id=COMMUNITY,
            title="Przekazanie skryptu z fizyki na portiernię CNT (B08)",
            required_tags=frozenset({"przekazanie"}),
            allowed_modes=frozenset({Mode.ALONG}),
            service_place_id="b08",
            handover_place_id="b26",
            earliest_at=at_dt(85),
            deadline_at=at_dt(180),
            service_minutes=2,
        ),
        Need(
            id="show_need_michal_notes",
            requester_id="u_michal",
            community_id=COMMUNITY,
            title="Przekazanie notatek z laboratorium z B19 do CNT (B08)",
            required_tags=frozenset({"przekazanie"}),
            allowed_modes=frozenset({Mode.ALONG}),
            service_place_id="b19",
            handover_place_id="b08",
            earliest_at=at_dt(240),
            deadline_at=at_dt(320),
            service_minutes=2,
        ),
    )
    for need in showcase_needs:
        store.insert_need(conn, need)

    # 3. Fuzje obliczone prawdziwym silnikiem: potwierdzone (z rezerwacją) i oczekujące na decyzję.
    _seed_engine_assignment(
        conn,
        graph,
        "show_plan_kasia_shop",
        "show_need_tomek_shop",
        fusion_id="show_fus_kasia_tomek",
        asg_id="show_asg_kasia_tomek",
        created_at=at(-15),
        confirm=True,
        res_id="show_res_kasia_tomek",
    )
    _seed_engine_assignment(
        conn,
        graph,
        "show_plan_michal_walk",
        "show_need_adam_cnt",
        fusion_id="show_fus_michal_adam",
        asg_id="show_asg_michal_adam",
        created_at=at(-12),
        confirm=True,
        res_id="show_res_michal_adam",
    )
    _seed_engine_assignment(
        conn,
        graph,
        "show_plan_adam_math",
        "show_need_tomek_math",
        fusion_id="show_fus_adam_tomek",
        asg_id="show_asg_adam_tomek",
        created_at=at(-8),
        confirm=False,
    )
    _seed_engine_assignment(
        conn,
        graph,
        "show_plan_kasia_shop",
        "show_need_julia_shop",
        fusion_id="show_fus_kasia_julia",
        asg_id="show_asg_kasia_julia",
        created_at=at(-5),
        confirm=False,
    )

    # 4. Zakończone fuzje z przeszłości (Fuzje -> Historia) oraz zgody na Role Switch (/powtorka).
    day = 24 * 60
    historical_needs = (
        (
            "h_show_need_tomek_1",
            "u_tomek",
            "Wspólna nauka do kolokwium z fizyki",
            ["nauka_razem"],
            ["TOGETHER"],
            "pracownia",
            None,
            -3 * day,
            -3 * day + 25,
            2,
            "COMPLETED",
        ),
        (
            "h_show_need_tomek_2",
            "u_tomek",
            "Nauczyć się ugotować makaron z sosem",
            ["nauka_gotowania"],
            ["TOGETHER"],
            "kuchnia",
            None,
            -day - 120,
            -day - 90,
            3,
            "COMPLETED",
        ),
        (
            "h_show_need_adam_declined",
            "u_adam",
            "Szybki wydruk instrukcji BHP przed labem",
            ["wydruk"],
            ["ALONG"],
            "ksero",
            "wydzial",
            -2 * day,
            -2 * day + 25,
            3,
            "CANCELLED",
        ),
    )
    conn.executemany(
        "INSERT INTO needs (id, requester_id, community_id, title, required_tags, allowed_modes,"
        " service_place_id, handover_place_id, earliest_at, deadline_at, service_minutes, created_at, status)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            (
                nid,
                uid,
                COMMUNITY,
                title,
                json.dumps(tags),
                json.dumps(modes),
                sp,
                hp,
                at(earliest),
                at(deadline),
                svc,
                at(earliest - 30),
                status,
            )
            for nid, uid, title, tags, modes, sp, hp, earliest, deadline, svc, status in historical_needs
        ],
    )

    historical_fusions = (
        (
            "h_fus_michal_tomek",
            "h_michal_2",
            2,
            at(-3 * day + 5),
            at(-3 * day + 18),
            "COMPLETED",
            "h_asg_michal_tomek",
            "h_show_need_tomek_1",
            "COMPLETED",
            "ACCEPTED",
            "ACCEPTED",
            2,
            0,
            at(-3 * day + 20),
            at(-3 * day + 22),
        ),
        (
            "h_fus_kasia_tomek",
            "h_kasia_3",
            15,
            at(-day - 115),
            at(-day - 102),
            "COMPLETED",
            "h_asg_kasia_tomek",
            "h_show_need_tomek_2",
            "COMPLETED",
            "ACCEPTED",
            "ACCEPTED",
            15,
            0,
            at(-day - 100),
            at(-day - 98),
        ),
        (
            "h_fus_tomek_adam",
            "h_tomek_1",
            4,
            at(-2 * day + 5),
            at(-2 * day + 18),
            "CLOSED",
            "h_asg_tomek_adam",
            "h_show_need_adam_declined",
            "DECLINED",
            "ACCEPTED",
            "DECLINED",
            4,
            0,
            None,
            None,
        ),
    )
    for (
        fid,
        pid,
        delta,
        s_at,
        e_at,
        fstatus,
        aid,
        nid,
        astatus,
        hdec,
        rdec,
        extra,
        cost,
        hconf,
        rconf,
    ) in historical_fusions:
        store.insert_fusion(
            conn,
            {
                "id": fid,
                "plan_id": pid,
                "plan_version": 1,
                "delta_minutes": delta,
                "proposed_schedule": "[]",
                "status": fstatus,
                "created_at": s_at,
            },
        )
        store.insert_assignment(
            conn,
            {
                "id": aid,
                "fusion_id": fid,
                "plan_id": pid,
                "need_id": nid,
                "need_version": 1,
                "status": astatus,
                "host_decision": hdec,
                "requester_decision": rdec,
                "proposed_start_at": s_at,
                "proposed_end_at": e_at,
                "extra_minutes": extra,
                "estimated_cost_grosz": cost,
                "version": 1,
            },
        )
        if hconf and rconf:
            store.update_assignment(conn, aid, 1, host_confirmed_at=hconf, requester_confirmed_at=rconf)

    # Obopólna zgoda Tomka i Michała aktywuje prawdziwy Role Switch na /powtorka.
    store.set_follow_up_consent(
        conn,
        user_id="u_tomek",
        other_user_id="u_michal",
        assignment_id="h_asg_michal_tomek",
        opt_in=True,
        at=at(-3 * day + 30),
    )
    store.set_follow_up_consent(
        conn,
        user_id="u_michal",
        other_user_id="u_tomek",
        assignment_id="h_asg_michal_tomek",
        opt_in=True,
        at=at(-3 * day + 32),
    )
    # Jednostronna zgoda Kasi (Tomek nie widzi jej prywatnej decyzji, dopóki sam się nie zgodzi).
    store.set_follow_up_consent(
        conn,
        user_id="u_kasia",
        other_user_id="u_tomek",
        assignment_id="h_asg_kasia_tomek",
        opt_in=True,
        at=at(-day - 90),
    )

    # 5. Rozbudowane projekty międzywydziałowe + przyjęte osoby i oczekujące zgłoszenia.
    for project in PROJECTS_SHOWCASE:
        projects.insert(conn, {**project, "community_id": COMMUNITY, "created_at": at(project["created"])})

    showcase_requests = (
        (
            "show_req_01",
            "proj_cad_01",
            "u_michal",
            "Mogę złożyć elektronikę i dobrać krańcówki 24 V.",
            ["Montaż i test"],
            -100,
            "ACCEPTED",
            -80,
        ),
        (
            "show_req_02",
            "proj_cad_01",
            "u_ola",
            "Mam dostęp do drukarki PETG w kole naukowym.",
            ["Druk 3D"],
            -65,
            "PENDING",
            None,
        ),
        (
            "show_req_03",
            "proj_prog_02",
            "u_tomek",
            "Chętnie zrobię scraper rozkładu w FastAPI.",
            ["Python / FastAPI"],
            -55,
            "ACCEPTED",
            -40,
        ),
        (
            "show_req_04",
            "proj_elek_01",
            "u_kasia",
            "Pomogę z pomiarami na oscyloskopie i lutowaniem SMD.",
            ["Lutowanie SMD"],
            -45,
            "PENDING",
            None,
        ),
        (
            "show_req_05",
            "proj_cad_02",
            "u_tomek",
            "Mam suwmiarkę i wydrukuję prototyp w TPU 95A.",
            ["Druk 3D"],
            -30,
            "PENDING",
            None,
        ),
        (
            "show_req_06",
            "proj_elek_02",
            "u_adam",
            "Ogarnę schemat płytki czujnikowej w KiCadzie.",
            ["KiCad / PCB"],
            -25,
            "ACCEPTED",
            -15,
        ),
    )
    for rid, pid, uid, msg, skills, created_m, status, decided_m in showcase_requests:
        projects.insert_request(
            conn,
            {
                "id": rid,
                "project_id": pid,
                "user_id": uid,
                "message": msg,
                "skills": skills,
                "created_at": at(created_m),
            },
        )
        if status != "PENDING" and decided_m is not None:
            projects.set_request_status(conn, rid, status, at(decided_m))

    _showcase_full_tabs(conn, graph, t)

    # 6. Duży zestaw do oceny wyglądu list: po 10–15 pozycji w Radarze, Fuzjach i Projektach (seed_bulk.py).
    seed_bulk.seed_bulk(conn, t, graph, COMMUNITY, _seed_engine_assignment, _route_base_end)


def _insert_past_need(conn: sqlite3.Connection, need: dict, at) -> None:
    """Potrzeba z historii (minuty względem T), zapisana od razu w stanie końcowym."""
    conn.execute(
        "INSERT INTO needs (id, requester_id, community_id, title, required_tags, allowed_modes,"
        " service_place_id, handover_place_id, earliest_at, deadline_at, service_minutes, created_at, status)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            need["id"],
            need["requester_id"],
            COMMUNITY,
            need["title"],
            json.dumps(need["tags"]),
            json.dumps(need["modes"]),
            need["place"],
            need.get("handover"),
            at(need["start"] - 10),
            at(need["start"] + 50),
            need["minutes"],
            at(need["start"] - 40),
            need["status"],
        ),
    )


def _insert_past_assignment(conn: sqlite3.Connection, item: dict, at) -> None:
    """Fuzja z historii: jak w sekcji 4 seeda showcase, jedno przypisanie na fuzję."""
    start, end = at(item["start"]), at(item["start"] + item["minutes"])
    store.insert_fusion(
        conn,
        {
            "id": f"fus_{item['id']}",
            "plan_id": item["plan_id"],
            "plan_version": 1,
            "delta_minutes": item["extra"],
            "proposed_schedule": "[]",
            "status": "PROPOSED",
            "created_at": at(item["start"] - 30),
        },
    )
    store.insert_assignment(
        conn,
        {
            "id": f"asg_{item['id']}",
            "fusion_id": f"fus_{item['id']}",
            "plan_id": item["plan_id"],
            "need_id": item["need"]["id"],
            "need_version": 1,
            "status": item["status"],
            "host_decision": item["host"],
            "requester_decision": item["requester"],
            "proposed_start_at": start,
            "proposed_end_at": end,
            "extra_minutes": item["extra"],
            "estimated_cost_grosz": 0,
            "version": 1,
        },
    )
    if item["status"] == "COMPLETED":
        done = at(item["start"] + item["minutes"] + 5)
        store.update_assignment(
            conn, f"asg_{item['id']}", 1, host_confirmed_at=done, requester_confirmed_at=done
        )
    store.set_fusion_status(conn, f"fus_{item['id']}")


def _showcase_full_tabs(conn: sqlite3.Connection, graph: CampusGraph, t: datetime) -> None:
    """Każda zakładka Fuzji ma kilka kart dla Tomka (konto domyślne) i coś dla pozostałych kont.

    Bieżące fuzje liczy Fusion Engine (``_seed_engine_assignment``); historia to wpisy w stanie końcowym,
    tak jak w sekcji 4. Wszystko fikcyjne. Scenariusze A i B zostają nietknięte.
    """

    def at_dt(minutes: int) -> datetime:
        return t + timedelta(minutes=minutes)

    def at(minutes: int) -> str:
        return clock.to_iso(at_dt(minutes))

    # 1. Dwa nowe plany na dziś: Ola wraca z wydziału przez ksero, Julia gotuje wieczorem.
    ola_stops = (PlanStop("wydzial", 0, 0), PlanStop("ksero", 1, 3), PlanStop("akademik", 2, 0))
    store.insert_plan(
        conn,
        Plan(
            id="show_plan_ola_print",
            host_id="u_ola",
            community_id=COMMUNITY,
            mode=Mode.ALONG,
            action_tag="ksero",
            title="Po laborkach: ksero w AEiI i powrót do Strzechy",
            created_at=at_dt(-10),
            start_at=at_dt(140),
            base_end_at=_route_base_end(graph, at_dt(140), ola_stops),
            accept_until=at_dt(125),
            extra_budget_minutes=10,
            max_requests=2,
            max_cost_grosz=0,
            stops=ola_stops,
            capabilities=(
                Capability(
                    tag="odbior",
                    type=CapabilityType.TASK,
                    quantity=2,
                    label="Odbiór gotowego wydruku z ksera",
                    conditions="Tylko wydruki opłacone wcześniej, niepoufne",
                ),
            ),
            conditions=("Przekazanie przy wejściu do akademika",),
        ),
    )
    store.insert_plan(
        conn,
        Plan(
            id="show_plan_julia_cook",
            host_id="u_julia",
            community_id=COMMUNITY,
            mode=Mode.TOGETHER,
            action_tag="gotowanie",
            title="Gotuję curry z ciecierzycą na cały tydzień",
            created_at=at_dt(-40),
            start_at=at_dt(300),
            base_end_at=at_dt(345),
            accept_until=at_dt(280),
            extra_budget_minutes=30,
            max_requests=2,
            max_cost_grosz=0,
            stops=(PlanStop("kuchnia", 0, 45),),
            capabilities=(
                Capability(
                    tag="nauka_gotowania",
                    type=CapabilityType.SKILL,
                    quantity=2,
                    label="Podstawy taniego gotowania",
                    conditions="Składniki na własną porcję przynosisz sam(a)",
                ),
            ),
            conditions=("Kuchnia wspólna akademika", "Pojemnik na swoją porcję"),
        ),
    )

    # 2. Nowe potrzeby: Tomek, Kasia i Michał (notatki Michała są już w sekcji 2 seeda showcase).
    for need in (
        Need(
            id="show_need_tomek_print",
            requester_id="u_tomek",
            community_id=COMMUNITY,
            title="Odebrać wydrukowane sprawozdanie z laboratorium",
            required_tags=frozenset({"odbior"}),
            allowed_modes=frozenset({Mode.ALONG}),
            service_place_id="ksero",
            handover_place_id="akademik",
            earliest_at=at_dt(130),
            deadline_at=at_dt(240),
            service_minutes=2,
        ),
        Need(
            id="show_need_tomek_cook",
            requester_id="u_tomek",
            community_id=COMMUNITY,
            title="Nauczyć się szybkiego obiadu na cały tydzień",
            required_tags=frozenset({"nauka_gotowania"}),
            allowed_modes=frozenset({Mode.TOGETHER}),
            service_place_id="kuchnia",
            earliest_at=at_dt(300),
            deadline_at=at_dt(420),
            service_minutes=20,
        ),
        Need(
            id="show_need_kasia_meter",
            requester_id="u_kasia",
            community_id=COMMUNITY,
            title="Oddać pożyczony multimetr na portiernię CNT (B08)",
            required_tags=frozenset({"przekazanie"}),
            allowed_modes=frozenset({Mode.ALONG}),
            service_place_id="b19",
            handover_place_id="b08",
            earliest_at=at_dt(240),
            deadline_at=at_dt(330),
            service_minutes=2,
        ),
    ):
        store.insert_need(conn, need)

    # 3. Bieżące fuzje z silnika. Tomek jako gospodarz: jedna potwierdzona, jedna czeka na jego zgodę.
    _seed_engine_assignment(
        conn, graph, "show_plan_tomek_cnt", "show_need_michal_notes",
        fusion_id="show_fus_tomek_michal", asg_id="show_asg_tomek_michal",
        created_at=at(-18), confirm=True, res_id="show_res_tomek_michal",
    )  # fmt: skip
    _seed_engine_assignment(
        conn, graph, "show_plan_tomek_cnt", "show_need_kasia_meter",
        fusion_id="show_fus_tomek_kasia", asg_id="show_asg_tomek_kasia",
        created_at=at(-6), waiting_for="host",
    )  # fmt: skip
    # Tomek jako potrzebujący: gotowanie u Julii potwierdzone, świeża propozycja od Oli.
    _seed_engine_assignment(
        conn, graph, "show_plan_julia_cook", "show_need_tomek_cook",
        fusion_id="show_fus_julia_tomek", asg_id="show_asg_julia_tomek",
        created_at=at(-22), confirm=True, res_id="show_res_julia_tomek",
    )  # fmt: skip
    _seed_engine_assignment(
        conn, graph, "show_plan_ola_print", "show_need_tomek_print",
        fusion_id="show_fus_ola_tomek", asg_id="show_asg_ola_tomek",
        created_at=at(-3), waiting_for="both",
    )  # fmt: skip

    # 4. Historia: wykonane i zamknięte fuzje z ostatnich dni na planach z HISTORY_PLANS.
    #    ``start`` w minutach względem T (T to 10:00 w demo), tak jak plany, na których się odbyły.
    past = (
        {  # Tomek po drodze na ksero odebrał wykrój dla Oli.
            "id": "show_past_tomek_ola",
            "plan_id": "h_tomek_2",
            "need": {"id": "h_show_need_ola_pattern", "requester_id": "u_ola",
                     "title": "Odebrać wydrukowany wykrój spódnicy z ksera", "tags": ["odbior"],
                     "modes": ["ALONG"], "place": "ksero", "handover": "wydzial", "minutes": 2},
            "start": -2 * DAY - 55, "minutes": 14, "extra": 3,
            "status": "COMPLETED", "host": "ACCEPTED", "requester": "ACCEPTED",
        },
        {  # Ola przy maszynie pomogła Tomkowi podszyć nogawki.
            "id": "show_past_ola_tomek",
            "plan_id": "h_ola_2",
            "need": {"id": "h_show_need_tomek_hem", "requester_id": "u_tomek",
                     "title": "Podszyć nogawki w spodniach od garnituru", "tags": ["naprawa_odziezy"],
                     "modes": ["TOGETHER"], "place": "pracownia", "minutes": 10},
            "start": -DAY + 8 * 60 + 45, "minutes": 10, "extra": 10,
            "status": "COMPLETED", "host": "ACCEPTED", "requester": "ACCEPTED",
        },
        {  # Kasia odwołała gotowanie (zmiana planu): bez konsekwencji dla obu stron.
            "id": "show_past_kasia_tomek",
            "plan_id": "h_kasia_2",
            "need": {"id": "h_show_need_tomek_cook", "requester_id": "u_tomek",
                     "title": "Nauczyć się zrobić leczo", "tags": ["nauka_gotowania"],
                     "modes": ["TOGETHER"], "place": "kuchnia", "minutes": 20},
            "start": -4 * DAY + 3 * 60 + 60, "minutes": 20, "extra": 20,
            "status": "CANCELLED", "host": "ACCEPTED", "requester": "ACCEPTED",
        },
        {  # Propozycja dla Julii minęła bez odpowiedzi: wygasła po TTL, nikt nic nie traci.
            "id": "show_past_tomek_julia",
            "plan_id": "h_tomek_1",
            "need": {"id": "h_show_need_julia_headphones", "requester_id": "u_julia",
                     "title": "Odebrać opłacone słuchawki ze sklepu", "tags": ["odbior"],
                     "modes": ["ALONG"], "place": "sklep", "handover": "wydzial", "minutes": 2},
            "start": -4 * DAY - 55, "minutes": 14, "extra": 2,
            "status": "EXPIRED", "host": "ACCEPTED", "requester": "PENDING",
        },
    )  # fmt: skip
    need_status = {"COMPLETED": "COMPLETED", "CANCELLED": "CANCELLED", "EXPIRED": "EXPIRED"}
    for item in past:
        _insert_past_need(
            conn, {**item["need"], "start": item["start"], "status": need_status[item["status"]]}, at
        )
        _insert_past_assignment(conn, item, at)

    # 5. Projekt Tomka, żeby konto domyślne miało też co rozpatrzyć w zakładce Projekty.
    projects.insert(
        conn,
        {
            "id": "proj_prog_03",
            "owner_id": "u_tomek",
            "category": "programowanie",
            "title": "Bot koła naukowego: przypomnienia o labach i wolnych drukarkach 3D",
            "description": (
                "Prosty bot na Discorda: czyta publiczny plan zajęć i grafik pracowni, "
                "przypomina o terminach sprawozdań. Bez logowania do systemów uczelni."
            ),
            "looking_for": ["Python / FastAPI", "Discord API", "Testowanie"],
            "spots": 3,
            "weekly_hours": 3,
            "place_id": "b08",
            "community_id": COMMUNITY,
            "created_at": at(-300),
        },
    )
    for rid, uid, msg, skills, created_m, status, decided_m in (
        ("show_req_07", "u_michal", "Robiłem bota do koła robotyki, ogarnę Discord API.", ["Discord API"],
         -200, "ACCEPTED", -150),
        ("show_req_08", "u_julia", "Mogę pisać testy i sprawdzać przypomnienia na telefonie.", ["Testowanie"],
         -50, "PENDING", None),
        ("show_req_09", "u_ola", "Znam FastAPI z projektu na bazy danych.", ["Python / FastAPI"],
         -20, "PENDING", None),
    ):  # fmt: skip
        projects.insert_request(
            conn,
            {"id": rid, "project_id": "proj_prog_03", "user_id": uid, "message": msg,
             "skills": skills, "created_at": at(created_m)},
        )  # fmt: skip
        if decided_m is not None:
            projects.set_request_status(conn, rid, status, at(decided_m))


def is_empty(conn: sqlite3.Connection) -> bool:
    return conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0
