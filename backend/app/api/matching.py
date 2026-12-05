"""Most między bazą a silnikiem dla dopasowań: ładuje dane, woła czyste funkcje, zwraca JSON.

Żadnych gotowych wyników: wszystko liczy ``app.engine`` na aktualnym stanie bazy i ``clock.now()``.

Kogo pokazujemy gospodarzowi w ``rejected``: tylko potrzeby „prawie pasujące”, czyli w trybie planu
i z tagami, które plan obsługuje (np. Kasia z paczką poza trasą). Potrzeby z innego trybu albo innej
dziedziny (lutownica przy szyciu) nie dotyczą tego planu, więc ich nie ujawniamy ani nie liczymy.
"""

from __future__ import annotations

import sqlite3
from datetime import datetime

from app.api import serialize
from app.api.errors import validation_error
from app.db import store
from app.engine.cluster import builder_for, evaluate, find_matches
from app.engine.constraints import ReasonCode, check_need, missing_tags
from app.engine.model import Need, Plan, PlanStatus, World


def concerns(plan: Plan, need: Need, world: World, now: datetime) -> bool:
    """Czy potrzeba w ogóle dotyczy planu (tryb, tagi, termin jeszcze nie minął)."""
    return plan.mode in need.allowed_modes and not missing_tags(plan, need, world) and need.deadline_at > now


def plan_matches(
    conn: sqlite3.Connection,
    plan: Plan,
    now: datetime,
    *,
    budget_minutes: int | None = None,
    need_ids: list[str] | None = None,
) -> dict:
    world = store.load_world(conn, plan.community_id)
    builder = builder_for(plan, store.load_graph(conn))
    needs = [n for n in store.list_needs(conn, plan.community_id) if concerns(plan, n, world, now)]
    result = find_matches(plan, needs, world, now, builder, budget_minutes=budget_minutes)
    needs_by_id = {need.id: need for need in needs}

    best = result.best
    if need_ids is not None:
        # Wybór gospodarza: liczymy dokładnie ten zestaw. Może przekroczyć limit (UI blokuje wtedy
        # „Zaproponuj”), ale musi być wykonalny poza budżetem.
        unknown = [need_id for need_id in need_ids if need_id not in needs_by_id]
        if not need_ids or unknown:
            raise validation_error({"need_ids": "Wybierz potrzeby z listy dopasowań tego planu."})
        chosen = [needs_by_id[need_id] for need_id in sorted(set(need_ids))]
        evaluation = evaluate(plan, chosen, world, builder, budget_minutes=budget_minutes)
        blocking = [
            v
            for need in chosen
            for v in check_need(plan, need, world, now, budget_minutes=budget_minutes).violations
            if v.code is not ReasonCode.OVER_BUDGET
        ] + [v for v in evaluation.violations if v.code is not ReasonCode.OVER_BUDGET]
        best = evaluation.option if not blocking else None

    return serialize.matches_json(
        plan,
        result,
        best,
        needs_by_id,
        world,
        now,
        preview=budget_minutes is not None,
    )


def need_matches(conn: sqlite3.Connection, need: Need, now: datetime) -> dict:
    """Plany, w których ta potrzeba jest wykonalna osobno, od najmniejszej delty."""
    world = store.load_world(conn, need.community_id)
    graph = store.load_graph(conn)
    found = []
    for plan in store.list_plans(conn, need.community_id, (PlanStatus.OPEN,)):
        if not concerns(plan, need, world, now):
            continue
        result = find_matches(plan, [need], world, now, builder_for(plan, graph))
        if result.best is not None:
            found.append((plan, result.best))
    found.sort(key=lambda item: (item[1].delta_minutes, item[0].start_at, item[0].id))
    return {
        "need": serialize.need_json(need, world, now),
        "plans": [
            {
                "plan": serialize.plan_json(plan, world, now),
                "option": serialize.option_json(option, {need.id: need}, world, now),
            }
            for plan, option in found
        ],
    }
