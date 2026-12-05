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
        "capabilities": [
            {
                "tag": "nauka_gotowania",
                "type": "SKILL",
                "label": "Podstawy gotowania",
                "quantity": 1,
                "conditions": "",
            }
        ],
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
    # Brak pasującego planu: stan oczekiwania, nie sztuczny match (§4.1).
    _need("need_lutownica", "u_kasia", "Pożyczyć lutownicę na 30 min", ["lutowanie"],
          ["TOGETHER"], "pracownia", None, 0, 4 * 60, 30),
)  # fmt: skip

# Kolejność kasowania: najpierw tabele zależne.
TABLES = (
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
    for plan in PLANS:
        base_end = plan["base_end"]
        if base_end is None:
            base_end = plan["start"] + graph.route_minutes(plan["place_ids"])
        conn.execute(
            "INSERT INTO plans (id, host_id, community_id, mode, action_tag, title, created_at, start_at,"
            " base_end_at, accept_until, extra_budget_minutes, max_requests, max_cost_grosz, conditions)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)",
            (
                plan["id"],
                plan["host_id"],
                COMMUNITY,
                plan["mode"],
                plan["action_tag"],
                plan["title"],
                at(0),
                at(plan["start"]),
                at(base_end),
                at(min(plan["ttl"], plan["start"])),
                plan["extra_budget_minutes"],
                plan["max_requests"],
                json.dumps(plan["conditions"], ensure_ascii=False),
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
        " service_place_id, handover_place_id, earliest_at, deadline_at, service_minutes, created_at)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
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
                at(0),
            )
            for n in NEEDS
        ],
    )


def is_empty(conn: sqlite3.Connection) -> bool:
    return conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0
