"""Dodatkowy, fikcyjny zestaw danych demo: około 5–7 pozycji w każdej liście (Radar, Fuzje, Projekty).

Dopinany na końcu ``seed.reset_showcase``. Wszystkie nowe plany i potrzeby są na jutro (T + 1 dzień), więc
nie wchodzą w okna scenariuszy A i B. Aktywne fuzje buduje prawdziwy Fusion Engine (helper ``assign`` z
seeda), a niewykonalna para zatrzymuje seed zamiast udawać dopasowanie. Historia (wykonane, odrzucone)
to zapisane w przeszłości rekordy, tak jak w bazowej historii seeda. Osoby i treści są fikcyjne.
"""

from __future__ import annotations

import sqlite3
from collections.abc import Callable
from datetime import datetime, timedelta

from app import clock
from app.db import projects, store
from app.engine.graph import CampusGraph
from app.engine.model import (
    Capability,
    CapabilityType,
    Mode,
    Need,
    NeedStatus,
    Plan,
    PlanStatus,
    PlanStop,
)

DAY = 24 * 60
TOMORROW = DAY  # minuty od T: jutro o tej samej godzinie co T

ODBIOR = (
    "odbior",
    CapabilityType.TASK,
    3,
    "Odbiór opłaconej rzeczy po drodze",
    "Tylko rzeczy opłacone i niepoufne",
)
PRZEKAZANIE = (
    "przekazanie",
    CapabilityType.TASK,
    3,
    "Przekazanie drobnej rzeczy między budynkami",
    "Lekkie rzeczy",
)
ZAKUP = ("zakup", CapabilityType.TASK, 3, "Drobny zakup po drodze", "Rzeczy mieszczące się w plecaku")
NAUKA = ("nauka_razem", CapabilityType.SKILL, 3, "Wspólna nauka", "Cicha strefa")
GOTOWANIE = ("nauka_gotowania", CapabilityType.SKILL, 2, "Podstawy gotowania", "Własne pojemniki")
MASZYNA = (
    "maszyna_do_szycia",
    CapabilityType.ITEM,
    2,
    "Maszyna do szycia",
    "Obsługa w obecności właściciela",
)

# id, host, tryb, preset, tytuł, start (min od jutra), przystanki (miejsce, obsługa), zdolności,
# limit minut, maks. osób, limit wydatków (gr), czas trwania (Together)
PlanRow = tuple[
    str, str, Mode, str, str, int, tuple[tuple[str, int], ...], tuple[tuple, ...], int, int, int, int
]

PLANS: tuple[PlanRow, ...] = (
    # Plany Tomka (Radar → Twoje plany).
    (
        "bulk_t_01",
        "u_tomek",
        Mode.ALONG,
        "zakupy",
        "Żabka na Akademickiej po wykładzie",
        0,
        (("akademik", 0), ("sklep", 4), ("b41", 0)),
        (ZAKUP,),
        12,
        3,
        3000,
        0,
    ),
    (
        "bulk_t_02",
        "u_tomek",
        Mode.ALONG,
        "ksero",
        "Ksero przed laborkami, potem Elektryczny",
        30,
        (("ksero", 2), ("wydzial", 0), ("b26", 0)),
        (ODBIOR,),
        10,
        3,
        0,
        0,
    ),
    (
        "bulk_t_06",
        "u_tomek",
        Mode.TOGETHER,
        "nauka",
        "Fizyka przed kolokwium w Bibliotece (B19)",
        150,
        (("b19", 0),),
        (NAUKA,),
        40,
        3,
        0,
        90,
    ),
    (
        "bulk_t_07",
        "u_tomek",
        Mode.TOGETHER,
        "gotowanie",
        "Gotuję makaron na cały tydzień",
        210,
        (("kuchnia", 0),),
        (GOTOWANIE,),
        30,
        2,
        0,
        60,
    ),
    # Plany innych osób (Radar potrzeb Tomka i fuzje do decyzji).
    (
        "bulk_o_01",
        "u_kasia",
        Mode.ALONG,
        "zakupy",
        "Zakupy na Łużyckiej i powrót do akademika",
        20,
        (("b28", 0), ("sklep", 4), ("akademik", 0)),
        (ZAKUP,),
        15,
        3,
        4000,
        0,
    ),
    (
        "bulk_o_02",
        "u_michal",
        Mode.ALONG,
        "wydzial",
        "Karlik (B40) przez CNT (B08) na Elektryczny",
        40,
        (("b40", 0), ("b08", 0), ("b26", 0)),
        (PRZEKAZANIE,),
        12,
        3,
        0,
        0,
    ),
    (
        "bulk_o_03",
        "u_adam",
        Mode.TOGETHER,
        "nauka",
        "Analiza matematyczna w Bibliotece (B19)",
        70,
        (("b19", 0),),
        (NAUKA,),
        40,
        3,
        0,
        60,
    ),
)

# id, kto, tytuł, tag, tryb, miejsce, przekazanie, start okna, koniec okna (min od jutra), minuty, koszt (gr)
NeedRow = tuple[str, str, str, str, Mode, str, str | None, int, int, int, int]

NEEDS: tuple[NeedRow, ...] = (
    # Potrzeby innych osób pasujące do planów Tomka (karty planów pokazują paczki).
    (
        "bulk_n_01",
        "u_julia",
        "Woda i bułki na laborki",
        "zakup",
        Mode.ALONG,
        "sklep",
        "b41",
        -20,
        200,
        3,
        900,
    ),
    (
        "bulk_n_03",
        "u_adam",
        "Odebrać wydruk sprawozdania z ksera",
        "odbior",
        Mode.ALONG,
        "ksero",
        "b26",
        0,
        240,
        2,
        0,
    ),
    (
        "bulk_n_08",
        "u_adam",
        "Powtórka z dynamiki przed kolokwium",
        "nauka_razem",
        Mode.TOGETHER,
        "b19",
        None,
        120,
        420,
        30,
        0,
    ),
    (
        "bulk_n_10",
        "u_michal",
        "Nauczyć się gotować makaron z sosem",
        "nauka_gotowania",
        Mode.TOGETHER,
        "kuchnia",
        None,
        180,
        480,
        20,
        0,
    ),
    # Potrzeby Tomka (Radar → Twoje potrzeby); część dostaje fuzje poniżej.
    (
        "bulk_tn_01",
        "u_tomek",
        "Mleko i płatki ze sklepu",
        "zakup",
        Mode.ALONG,
        "sklep",
        "akademik",
        0,
        240,
        3,
        800,
    ),
    (
        "bulk_tn_02",
        "u_tomek",
        "Przekazać ładowarkę do CNT (B08)",
        "przekazanie",
        Mode.ALONG,
        "b40",
        "b08",
        20,
        260,
        2,
        0,
    ),
    (
        "bulk_tn_03",
        "u_tomek",
        "Całki podwójne przed kolokwium",
        "nauka_razem",
        Mode.TOGETHER,
        "b19",
        None,
        50,
        300,
        30,
        0,
    ),
)

# Fuzje przez silnik: (plan, potrzeba, potwierdzona?). Oczekujące = gospodarz już przyjął, czeka zgoda Tomka.
ASSIGNMENTS = (
    ("bulk_o_01", "bulk_tn_01", False),
    ("bulk_o_02", "bulk_tn_02", False),
    ("bulk_o_03", "bulk_tn_03", True),
    # Tomek jako gospodarz: potwierdzone udziały innych osób w jego planach.
    ("bulk_t_02", "bulk_n_03", True),
    ("bulk_t_06", "bulk_n_08", True),
)

# Historia Tomka: (id, gospodarz, preset, tytuł planu, dni temu, godzina, kto potrzebuje, tytuł potrzeby,
# tag, tryb, miejsce, status przypisania, dodatkowe minuty). COMPLETED = Wykonane, reszta = Zamknięte.
HISTORY = (
    (
        "h1",
        "u_kasia",
        "zakupy",
        "Zakupy po zajęciach",
        1,
        12,
        "u_tomek",
        "Kawa i mleko ze sklepu",
        "zakup",
        Mode.ALONG,
        "sklep",
        "COMPLETED",
        3,
    ),
    (
        "h2",
        "u_adam",
        "nauka",
        "Matematyka dyskretna w B19",
        1,
        16,
        "u_tomek",
        "Grafy i drzewa przed kolokwium",
        "nauka_razem",
        Mode.TOGETHER,
        "b19",
        "COMPLETED",
        25,
    ),
    (
        "h11",
        "u_tomek",
        "zakupy",
        "Zakupy wieczorem",
        1,
        19,
        "u_adam",
        "Kupić baterie AAA",
        "zakup",
        Mode.ALONG,
        "sklep",
        "DECLINED",
        3,
    ),
    (
        "h12",
        "u_julia",
        "nauka",
        "Fizyka w Bibliotece",
        2,
        14,
        "u_tomek",
        "Optyka: zadania z soczewek",
        "nauka_razem",
        Mode.TOGETHER,
        "b19",
        "CANCELLED",
        20,
    ),
)

PROJECTS = (
    (
        "bulk_proj_01",
        "u_tomek",
        "programowanie",
        "Bot na Discorda z planem zajęć grupy",
        "Bot pokazuje dzisiejsze zajęcia i zmiany sal. Backend w Pythonie jest, brakuje komend i testów.",
        ["Python / FastAPI", "Testowanie"],
        2,
        3,
        "b19",
        -60,
    ),
    (
        "bulk_proj_04",
        "u_julia",
        "programowanie",
        "Giełda notatek dla roku",
        "Strona, na której rok wrzuca notatki z wykładów z tagami przedmiotów. Mam projekt bazy.",
        ["React lub HTML/CSS", "Python / FastAPI"],
        3,
        4,
        "b19",
        -260,
    ),
    (
        "bulk_proj_05",
        "u_adam",
        "elektronika",
        "Zegar binarny na LED do pokoju",
        "Płytka uniwersalna, RTC DS3231 i 18 diod. Potrzebuję pomocy z lutowaniem i kodem.",
        ["Lutowanie", "Arduino / C++"],
        1,
        2,
        "pracownia",
        -300,
    ),
)

# Zgłoszenia: (id, projekt, kto, wiadomość, umiejętności, minuty temu, status).
REQUESTS = (
    (
        "bulk_req_01",
        "bulk_proj_01",
        "u_ola",
        "Pisałam boty w discord.py, zrobię komendy.",
        ["Python / FastAPI"],
        -40,
        "PENDING",
    ),
    ("bulk_req_02", "bulk_proj_01", "u_adam", "Mogę napisać testy w pytest.", ["Testowanie"], -35, "PENDING"),
    (
        "bulk_req_07",
        "bulk_proj_04",
        "u_tomek",
        "Mogę zrobić API do wyszukiwania notatek.",
        ["Python / FastAPI"],
        -200,
        "PENDING",
    ),
    (
        "bulk_req_08",
        "bulk_proj_05",
        "u_tomek",
        "Lutowałem już zegar na DS3231.",
        ["Lutowanie"],
        -250,
        "ACCEPTED",
    ),
)

Assign = Callable[..., None]
BaseEnd = Callable[[CampusGraph, datetime, tuple[PlanStop, ...]], datetime]


def _capabilities(rows: tuple[tuple, ...]) -> tuple[Capability, ...]:
    return tuple(Capability(tag=t, type=k, quantity=q, label=lab, conditions=c) for t, k, q, lab, c in rows)


def seed_bulk(
    conn: sqlite3.Connection,
    t: datetime,
    graph: CampusGraph,
    community: str,
    assign: Assign,
    base_end: BaseEnd,
) -> None:
    """Dokłada duży zestaw danych demo do już wgranego seeda showcase."""

    def at_dt(minutes: int) -> datetime:
        return t + timedelta(minutes=minutes)

    for pid, host, mode, preset, title, start, stops_rows, caps, budget, max_req, max_cost, duration in PLANS:
        start_at = at_dt(TOMORROW + start)
        stops = tuple(PlanStop(place, index, svc) for index, (place, svc) in enumerate(stops_rows))
        end_at = (
            start_at + timedelta(minutes=duration)
            if mode is Mode.TOGETHER
            else base_end(graph, start_at, stops)
        )
        store.insert_plan(
            conn,
            Plan(
                id=pid,
                host_id=host,
                community_id=community,
                mode=mode,
                action_tag=preset,
                title=title,
                created_at=at_dt(-30),
                start_at=start_at,
                base_end_at=end_at,
                accept_until=start_at - timedelta(minutes=10),
                extra_budget_minutes=budget,
                max_requests=max_req,
                max_cost_grosz=max_cost,
                stops=stops,
                capabilities=_capabilities(caps),
                conditions=("Miejsce publiczne", "Odmowa bez konsekwencji"),
            ),
        )

    for nid, who, title, tag, mode, place, handover, earliest, deadline, minutes, cost in NEEDS:
        store.insert_need(
            conn,
            Need(
                id=nid,
                requester_id=who,
                community_id=community,
                title=title,
                required_tags=frozenset({tag}),
                allowed_modes=frozenset({mode}),
                service_place_id=place,
                handover_place_id=handover,
                earliest_at=at_dt(TOMORROW + earliest),
                deadline_at=at_dt(TOMORROW + deadline),
                service_minutes=minutes,
                estimated_cost_grosz=cost,
                max_cost_grosz=cost,
            ),
        )

    for index, (plan_id, need_id, confirm) in enumerate(ASSIGNMENTS):
        suffix = f"{plan_id}_{need_id}"
        assign(
            conn,
            graph,
            plan_id,
            need_id,
            fusion_id=f"fus_{suffix}",
            asg_id=f"asg_{suffix}",
            created_at=clock.to_iso(at_dt(-60 + index * 3)),
            confirm=confirm,
            res_id=f"res_{suffix}" if confirm else None,
        )

    _seed_history(conn, at_dt, community)

    for pid, owner, category, title, description, looking_for, spots, hours, place, created in PROJECTS:
        projects.insert(
            conn,
            {
                "id": pid,
                "owner_id": owner,
                "category": category,
                "title": title,
                "description": description,
                "looking_for": looking_for,
                "spots": spots,
                "weekly_hours": hours,
                "place_id": place,
                "community_id": community,
                "created_at": clock.to_iso(at_dt(created)),
            },
        )
    for rid, pid, who, message, skills, created, status in REQUESTS:
        projects.insert_request(
            conn,
            {
                "id": rid,
                "project_id": pid,
                "user_id": who,
                "message": message,
                "skills": skills,
                "created_at": clock.to_iso(at_dt(created)),
            },
        )
        if status != "PENDING":
            projects.set_request_status(conn, rid, status, clock.to_iso(at_dt(created + 15)))


def _seed_history(conn: sqlite3.Connection, at_dt: Callable[[int], datetime], community: str) -> None:
    """Zakończone i zamknięte fuzje z ostatnich dni: rekordy z przeszłości, bez ponownego liczenia."""
    for (
        hid,
        host,
        preset,
        plan_title,
        days_ago,
        hour,
        who,
        need_title,
        tag,
        mode,
        place,
        status,
        extra,
    ) in HISTORY:
        start = at_dt(-days_ago * DAY + (hour - 10) * 60)
        end = start + timedelta(minutes=30 + extra)
        plan_id, need_id = f"bulk_hp_{hid}", f"bulk_hn_{hid}"
        store.insert_plan(
            conn,
            Plan(
                id=plan_id,
                host_id=host,
                community_id=community,
                mode=mode,
                action_tag=preset,
                title=plan_title,
                created_at=start - timedelta(minutes=30),
                start_at=start,
                base_end_at=start + timedelta(minutes=30),
                accept_until=start - timedelta(minutes=10),
                extra_budget_minutes=max(extra, 10),
                max_requests=2,
                max_cost_grosz=3000 if tag == "zakup" else 0,
                stops=(PlanStop(place, 0, 0),),
                capabilities=(Capability(tag=tag, type=CapabilityType.TASK, quantity=2, label=plan_title),),
                status=PlanStatus.COMPLETED,
            ),
        )
        need_status = {
            "COMPLETED": NeedStatus.COMPLETED,
            "EXPIRED": NeedStatus.EXPIRED,
        }.get(status, NeedStatus.CANCELLED)
        store.insert_need(
            conn,
            Need(
                id=need_id,
                requester_id=who,
                community_id=community,
                title=need_title,
                required_tags=frozenset({tag}),
                allowed_modes=frozenset({mode}),
                service_place_id=place,
                earliest_at=start - timedelta(minutes=30),
                deadline_at=end + timedelta(minutes=30),
                service_minutes=extra,
                status=need_status,
            ),
        )
        done = status == "COMPLETED"
        store.insert_fusion(
            conn,
            {
                "id": f"bulk_hf_{hid}",
                "plan_id": plan_id,
                "plan_version": 1,
                "delta_minutes": extra,
                "proposed_schedule": "[]",
                "status": "COMPLETED" if done else "CLOSED",
                "created_at": clock.to_iso(start - timedelta(minutes=20)),
            },
        )
        store.insert_assignment(
            conn,
            {
                "id": f"bulk_ha_{hid}",
                "fusion_id": f"bulk_hf_{hid}",
                "plan_id": plan_id,
                "need_id": need_id,
                "need_version": 1,
                "status": status,
                "host_decision": "ACCEPTED",
                "requester_decision": "DECLINED" if status == "DECLINED" else "ACCEPTED",
                "proposed_start_at": clock.to_iso(start),
                "proposed_end_at": clock.to_iso(end),
                "extra_minutes": extra,
                "estimated_cost_grosz": 0,
                "version": 1,
            },
        )
        if done:
            confirmed = clock.to_iso(end + timedelta(minutes=5))
            store.update_assignment(
                conn, f"bulk_ha_{hid}", 1, host_confirmed_at=confirmed, requester_confirmed_at=confirmed
            )
