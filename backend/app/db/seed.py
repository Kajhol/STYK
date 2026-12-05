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
from app.campus.data import CAMPUS_MAP
from app.db import projects
from app.engine.graph import CampusGraph
from app.engine.model import Edge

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
)

ODBIOR = {
    "tag": "odbior",
    "type": "TASK",
    "label": "Odbiór i przekazanie drobnej rzeczy",
    "quantity": 3,
    "conditions": "Tylko rzeczy opłacone i niepoufne",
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
    _need("buy_01", "u_michal", "Kupić baterie AA w sklepie elektronicznym", ["zakupy"],
          ["ALONG"], "sklep", "wydzial", 0, 45, 3),
    # Role Switch: Ola chce się nauczyć taniego posiłku (jutro 13:00–14:30), pasuje do gotowania Julii.
    _need("cook_need_01", "u_ola", "Chcę nauczyć się taniego posiłku", ["nauka_gotowania"],
          ["TOGETHER"], "kuchnia", None, 27 * 60, 28 * 60 + 30, 20),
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
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)",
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


def is_empty(conn: sqlite3.Connection) -> bool:
    return conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0
