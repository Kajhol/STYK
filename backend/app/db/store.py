"""Odczyt i zapis obiektów silnika w SQLite (wiersze <-> dataclasses z ``app.engine.model``).

Silnik nie zna bazy: API ładuje stąd ``Plan``, ``Need`` i ``World``, woła czyste funkcje silnika
i zapisuje zmiany. Zapis z kontrolą wersji: ``UPDATE ... WHERE version = ?`` (T10).
"""

from __future__ import annotations

import json
import sqlite3
from collections.abc import Iterable
from dataclasses import replace
from datetime import datetime

from app import clock
from app.engine.graph import CampusGraph
from app.engine.model import (
    Block,
    Capability,
    Edge,
    Need,
    NeedStatus,
    Place,
    Plan,
    PlanStatus,
    PlanStop,
    Reservation,
    User,
    World,
)

ACTIVE_PLAN_STATUSES = (PlanStatus.OPEN, PlanStatus.CLOSED_TO_JOIN)


class VersionConflict(Exception):
    def __init__(self, current_version: int) -> None:
        super().__init__(current_version)
        self.current_version = current_version


def _placeholders(values: Iterable) -> str:
    return ", ".join("?" for _ in values)


# --- Użytkownicy, punkty, graf -------------------------------------------------------------


def _user(row: sqlite3.Row) -> User:
    return User(row["id"], row["display_name"], row["community_id"], bool(row["active"]))


def get_user(conn: sqlite3.Connection, user_id: str) -> User | None:
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    return _user(row) if row else None


def list_users(conn: sqlite3.Connection) -> list[User]:
    return [_user(row) for row in conn.execute("SELECT * FROM users WHERE active = 1 ORDER BY rowid")]


def list_places(conn: sqlite3.Connection, community_id: str | None = None) -> list[Place]:
    sql = "SELECT * FROM places WHERE public_zone = 1"
    params: tuple = ()
    if community_id is not None:
        sql += " AND community_id = ?"
        params = (community_id,)
    return [
        Place(row["id"], row["community_id"], row["label"], bool(row["public_zone"]), row["x"], row["y"])
        for row in conn.execute(sql + " ORDER BY rowid", params)
    ]


def list_edges(conn: sqlite3.Connection) -> list[Edge]:
    return [
        Edge(row["from_place_id"], row["to_place_id"], row["travel_minutes"], bool(row["active"]))
        for row in conn.execute("SELECT * FROM edges ORDER BY rowid")
    ]


def load_graph(conn: sqlite3.Connection) -> CampusGraph:
    return CampusGraph(list_edges(conn))


def load_world(conn: sqlite3.Connection, community_id: str) -> World:
    users = {
        row["id"]: _user(row)
        for row in conn.execute("SELECT * FROM users WHERE community_id = ?", (community_id,))
    }
    places = {
        row["id"]: Place(
            row["id"], row["community_id"], row["label"], bool(row["public_zone"]), row["x"], row["y"]
        )
        for row in conn.execute("SELECT * FROM places WHERE community_id = ?", (community_id,))
    }
    blocks = tuple(
        Block(row["blocker_id"], row["blocked_id"]) for row in conn.execute("SELECT * FROM blocks")
    )
    reservations = tuple(
        Reservation(
            row["id"],
            row["plan_id"],
            row["need_id"],
            row["assignment_id"],
            clock.parse_iso(row["start_at"]),
            clock.parse_iso(row["end_at"]),
            row["extra_minutes"],
            row["cost_grosz"],
            row["status"],
        )
        for row in conn.execute("SELECT * FROM reservations WHERE status = 'ACTIVE'")
    )
    requirements: dict[str, set[str]] = {}
    for row in conn.execute("SELECT * FROM tag_requirements"):
        requirements.setdefault(row["result_tag"], set()).add(row["capability_tag"])
    return World(
        users=users,
        places=places,
        blocks=blocks,
        reservations=reservations,
        tag_requirements={tag: frozenset(caps) for tag, caps in requirements.items()},
    )


# --- Presety -------------------------------------------------------------------------------


def list_presets(conn: sqlite3.Connection) -> list[dict]:
    return [
        {
            "id": row["id"],
            "label": row["label"],
            "mode": row["mode"],
            "title": row["title"],
            "tags": json.loads(row["tags"]),
            "place_ids": json.loads(row["place_ids"]),
            "capabilities": json.loads(row["capabilities"]),
        }
        for row in conn.execute("SELECT * FROM presets ORDER BY sort_order")
    ]


def capability_catalog(conn: sqlite3.Connection) -> dict[str, Capability]:
    """Znane zdolności (z presetów): tag -> typ, opis, domyślna ilość i warunki."""
    catalog: dict[str, Capability] = {}
    for preset in list_presets(conn):
        for cap in preset["capabilities"]:
            catalog.setdefault(
                cap["tag"],
                Capability(cap["tag"], cap["type"], cap["quantity"], cap["label"], cap["conditions"]),
            )
    return catalog


# --- Plany ---------------------------------------------------------------------------------


def _plans(conn: sqlite3.Connection, rows: list[sqlite3.Row]) -> list[Plan]:
    if not rows:
        return []
    ids = [row["id"] for row in rows]
    marks = _placeholders(ids)
    stops: dict[str, list[PlanStop]] = {}
    for row in conn.execute(f"SELECT * FROM plan_stops WHERE plan_id IN ({marks})", ids):
        stops.setdefault(row["plan_id"], []).append(
            PlanStop(row["place_id"], row["order_index"], row["base_service_minutes"])
        )
    caps: dict[str, list[Capability]] = {}
    for row in conn.execute(f"SELECT * FROM capabilities WHERE plan_id IN ({marks}) ORDER BY rowid", ids):
        caps.setdefault(row["plan_id"], []).append(
            Capability(row["tag"], row["type"], row["quantity"], row["label"], row["conditions"])
        )
    return [
        Plan(
            id=row["id"],
            host_id=row["host_id"],
            community_id=row["community_id"],
            mode=row["mode"],
            action_tag=row["action_tag"],
            title=row["title"],
            created_at=clock.parse_iso(row["created_at"]),
            start_at=clock.parse_iso(row["start_at"]),
            base_end_at=clock.parse_iso(row["base_end_at"]),
            accept_until=clock.parse_iso(row["accept_until"]),
            extra_budget_minutes=row["extra_budget_minutes"],
            max_requests=row["max_requests"],
            max_cost_grosz=row["max_cost_grosz"],
            stops=tuple(stops.get(row["id"], ())),
            capabilities=tuple(caps.get(row["id"], ())),
            allowed_detour_place_ids=frozenset(json.loads(row["allowed_detour_place_ids"])),
            conditions=tuple(json.loads(row["conditions"])),
            status=row["status"],
            version=row["version"],
        )
        for row in rows
    ]


def get_plan(conn: sqlite3.Connection, plan_id: str) -> Plan | None:
    plans = _plans(conn, conn.execute("SELECT * FROM plans WHERE id = ?", (plan_id,)).fetchall())
    return plans[0] if plans else None


def list_plans(
    conn: sqlite3.Connection, community_id: str, statuses: Iterable[PlanStatus] = ACTIVE_PLAN_STATUSES
) -> list[Plan]:
    statuses = [str(status) for status in statuses]
    rows = conn.execute(
        f"SELECT * FROM plans WHERE community_id = ? AND status IN ({_placeholders(statuses)})"
        " ORDER BY start_at, id",
        (community_id, *statuses),
    ).fetchall()
    return _plans(conn, rows)


def insert_plan(conn: sqlite3.Connection, plan: Plan) -> None:
    conn.execute(
        "INSERT INTO plans (id, host_id, community_id, mode, action_tag, title, created_at, start_at,"
        " base_end_at, accept_until, extra_budget_minutes, max_requests, max_cost_grosz,"
        " allowed_detour_place_ids, conditions, status, version)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            plan.id,
            plan.host_id,
            plan.community_id,
            str(plan.mode),
            plan.action_tag,
            plan.title,
            clock.to_iso(plan.created_at),
            clock.to_iso(plan.start_at),
            clock.to_iso(plan.base_end_at),
            clock.to_iso(plan.accept_until),
            plan.extra_budget_minutes,
            plan.max_requests,
            plan.max_cost_grosz,
            json.dumps(sorted(plan.allowed_detour_place_ids)),
            json.dumps(list(plan.conditions), ensure_ascii=False),
            str(plan.status),
            plan.version,
        ),
    )
    conn.executemany(
        "INSERT INTO plan_stops (plan_id, place_id, order_index, base_service_minutes) VALUES (?, ?, ?, ?)",
        [(plan.id, s.place_id, s.order_index, s.base_service_minutes) for s in plan.stops],
    )
    conn.executemany(
        "INSERT INTO capabilities (plan_id, tag, type, label, quantity, conditions)"
        " VALUES (?, ?, ?, ?, ?, ?)",
        [(plan.id, c.tag, str(c.type), c.label, c.quantity, c.conditions) for c in plan.capabilities],
    )


def update_plan(conn: sqlite3.Connection, plan: Plan, expected_version: int) -> Plan:
    """Zapisuje zmienione pola planu, jeśli nikt go nie zmienił od ``expected_version``."""
    updated = replace(plan, version=expected_version + 1)
    cursor = conn.execute(
        "UPDATE plans SET title = ?, extra_budget_minutes = ?, max_requests = ?, max_cost_grosz = ?,"
        " allowed_detour_place_ids = ?, conditions = ?, status = ?, version = ? WHERE id = ? AND version = ?",
        (
            updated.title,
            updated.extra_budget_minutes,
            updated.max_requests,
            updated.max_cost_grosz,
            json.dumps(sorted(updated.allowed_detour_place_ids)),
            json.dumps(list(updated.conditions), ensure_ascii=False),
            str(updated.status),
            updated.version,
            updated.id,
            expected_version,
        ),
    )
    if cursor.rowcount != 1:
        current = conn.execute("SELECT version FROM plans WHERE id = ?", (plan.id,)).fetchone()
        raise VersionConflict(current["version"] if current else 0)
    return updated


# --- Potrzeby ------------------------------------------------------------------------------


def _need(row: sqlite3.Row) -> Need:
    return Need(
        id=row["id"],
        requester_id=row["requester_id"],
        community_id=row["community_id"],
        title=row["title"],
        required_tags=frozenset(json.loads(row["required_tags"])),
        allowed_modes=frozenset(json.loads(row["allowed_modes"])),
        service_place_id=row["service_place_id"],
        handover_place_id=row["handover_place_id"],
        earliest_at=clock.parse_iso(row["earliest_at"]),
        deadline_at=clock.parse_iso(row["deadline_at"]),
        service_minutes=row["service_minutes"],
        quantity=row["quantity"],
        estimated_cost_grosz=row["estimated_cost_grosz"],
        max_cost_grosz=row["max_cost_grosz"],
        status=row["status"],
        version=row["version"],
    )


def get_need(conn: sqlite3.Connection, need_id: str) -> Need | None:
    row = conn.execute("SELECT * FROM needs WHERE id = ?", (need_id,)).fetchone()
    return _need(row) if row else None


def list_needs(
    conn: sqlite3.Connection, community_id: str, statuses: Iterable[NeedStatus] = (NeedStatus.OPEN,)
) -> list[Need]:
    statuses = [str(status) for status in statuses]
    rows = conn.execute(
        f"SELECT * FROM needs WHERE community_id = ? AND status IN ({_placeholders(statuses)}) ORDER BY id",
        (community_id, *statuses),
    ).fetchall()
    return [_need(row) for row in rows]


def list_own_needs_since(
    conn: sqlite3.Connection, requester_id: str, since: datetime
) -> list[tuple[Need, datetime]]:
    """Potrzeby jednej osoby dodane od ``since`` (z chwilą dodania), od najnowszej. Do nawyków."""
    rows = conn.execute(
        "SELECT * FROM needs WHERE requester_id = ? AND created_at >= ? ORDER BY created_at DESC, id",
        (requester_id, clock.to_iso(since)),
    ).fetchall()
    return [(_need(row), clock.parse_iso(row["created_at"])) for row in rows]


def list_own_plans_since(conn: sqlite3.Connection, host_id: str, since: datetime) -> list[Plan]:
    """Plany jednej osoby utworzone od ``since``, od najnowszego. Do podpowiedzi z nawyków."""
    rows = conn.execute(
        "SELECT * FROM plans WHERE host_id = ? AND created_at >= ? ORDER BY created_at DESC, id",
        (host_id, clock.to_iso(since)),
    ).fetchall()
    return _plans(conn, rows)


def insert_need(conn: sqlite3.Connection, need: Need) -> None:
    conn.execute(
        "INSERT INTO needs (id, requester_id, community_id, title, required_tags, allowed_modes,"
        " service_place_id, handover_place_id, earliest_at, deadline_at, service_minutes, quantity,"
        " estimated_cost_grosz, max_cost_grosz, status, version, created_at)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            need.id,
            need.requester_id,
            need.community_id,
            need.title,
            json.dumps(sorted(need.required_tags)),
            json.dumps(sorted(str(mode) for mode in need.allowed_modes)),
            need.service_place_id,
            need.handover_place_id,
            clock.to_iso(need.earliest_at),
            clock.to_iso(need.deadline_at),
            need.service_minutes,
            need.quantity,
            need.estimated_cost_grosz,
            need.max_cost_grosz,
            str(need.status),
            need.version,
            clock.to_iso(clock.now()),
        ),
    )


def update_need(conn: sqlite3.Connection, need: Need, expected_version: int) -> Need:
    updated = replace(need, version=expected_version + 1)
    cursor = conn.execute(
        "UPDATE needs SET title = ?, earliest_at = ?, deadline_at = ?, service_minutes = ?,"
        " estimated_cost_grosz = ?, max_cost_grosz = ?, status = ?, version = ? WHERE id = ? AND version = ?",
        (
            updated.title,
            clock.to_iso(updated.earliest_at),
            clock.to_iso(updated.deadline_at),
            updated.service_minutes,
            updated.estimated_cost_grosz,
            updated.max_cost_grosz,
            str(updated.status),
            updated.version,
            updated.id,
            expected_version,
        ),
    )
    if cursor.rowcount != 1:
        current = conn.execute("SELECT version FROM needs WHERE id = ?", (need.id,)).fetchone()
        raise VersionConflict(current["version"] if current else 0)
    return updated


def count(conn: sqlite3.Connection, table: str, where: str = "1 = 1") -> int:
    return conn.execute(f"SELECT COUNT(*) FROM {table} WHERE {where}").fetchone()[0]  # noqa: S608 - stałe z kodu


# --- Fuzje, przypisania, rezerwacje (§6, §7 on_accept) --------------------------------------

PENDING_ASSIGNMENT_STATUSES = ("PROPOSED", "PARTIALLY_ACCEPTED")


def insert_fusion(conn: sqlite3.Connection, fusion: dict) -> None:
    conn.execute(
        "INSERT INTO fusions (id, plan_id, plan_version, delta_minutes, proposed_schedule, status,"
        " created_at)"
        " VALUES (:id, :plan_id, :plan_version, :delta_minutes, :proposed_schedule, :status, :created_at)",
        fusion,
    )


def get_fusion(conn: sqlite3.Connection, fusion_id: str) -> sqlite3.Row | None:
    return conn.execute("SELECT * FROM fusions WHERE id = ?", (fusion_id,)).fetchone()


def insert_assignment(conn: sqlite3.Connection, assignment: dict) -> None:
    conn.execute(
        "INSERT INTO assignments (id, fusion_id, plan_id, need_id, need_version, status, host_decision,"
        " requester_decision, proposed_start_at, proposed_end_at, extra_minutes, estimated_cost_grosz,"
        " version)"
        " VALUES (:id, :fusion_id, :plan_id, :need_id, :need_version, :status, :host_decision,"
        " :requester_decision, :proposed_start_at, :proposed_end_at, :extra_minutes, :estimated_cost_grosz,"
        " :version)",
        assignment,
    )


def get_assignment(conn: sqlite3.Connection, assignment_id: str) -> sqlite3.Row | None:
    return conn.execute("SELECT * FROM assignments WHERE id = ?", (assignment_id,)).fetchone()


def list_assignments_for_user(conn: sqlite3.Connection, user_id: str) -> list[sqlite3.Row]:
    return conn.execute(
        "SELECT a.* FROM assignments a JOIN plans p ON p.id = a.plan_id JOIN needs n ON n.id = a.need_id"
        " WHERE p.host_id = ? OR n.requester_id = ? ORDER BY a.proposed_start_at, a.id",
        (user_id, user_id),
    ).fetchall()


def list_plan_assignments(conn: sqlite3.Connection, plan_id: str) -> list[sqlite3.Row]:
    return conn.execute(
        "SELECT * FROM assignments WHERE plan_id = ? ORDER BY proposed_start_at, id", (plan_id,)
    ).fetchall()


def list_fusion_assignments(conn: sqlite3.Connection, fusion_id: str) -> list[sqlite3.Row]:
    return conn.execute(
        "SELECT * FROM assignments WHERE fusion_id = ? ORDER BY proposed_start_at, id", (fusion_id,)
    ).fetchall()


def update_assignment(conn: sqlite3.Connection, assignment_id: str, expected_version: int, **fields) -> None:
    """Zmienia pola przypisania i podbija wersję; inna wersja w bazie = konflikt (T10)."""
    columns = ", ".join(f"{name} = :{name}" for name in fields)
    cursor = conn.execute(
        f"UPDATE assignments SET {columns}, version = version + 1 WHERE id = :id AND version = :expected",
        {**fields, "id": assignment_id, "expected": expected_version},
    )
    if cursor.rowcount != 1:
        current = get_assignment(conn, assignment_id)
        raise VersionConflict(current["version"] if current else 0)


def expire_pending_assignments(
    conn: sqlite3.Connection, *, need_id: str, plan_id: str | None = None, except_id: str | None = None
) -> None:
    """Niepotwierdzone propozycje dla tej potrzeby przestają obowiązywać (zastąpione albo zajęte)."""
    sql = (
        "UPDATE assignments SET status = 'EXPIRED', version = version + 1"
        f" WHERE need_id = ? AND status IN {PENDING_ASSIGNMENT_STATUSES} AND id IS NOT ?"
    )
    params: list = [need_id, except_id]
    if plan_id is not None:
        sql += " AND plan_id = ?"
        params.append(plan_id)
    conn.execute(sql, params)


def set_fusion_status(conn: sqlite3.Connection, fusion_id: str) -> str:
    """Status fuzji to agregat przypisań, nie źródło prawdy (§6)."""
    statuses = {row["status"] for row in list_fusion_assignments(conn, fusion_id)}
    if statuses & set(PENDING_ASSIGNMENT_STATUSES):
        status = "PROPOSED"
    elif "CONFIRMED" in statuses:
        status = "CONFIRMED"
    elif "COMPLETED" in statuses:
        status = "COMPLETED"
    else:
        status = "CLOSED"
    conn.execute("UPDATE fusions SET status = ? WHERE id = ?", (status, fusion_id))
    return status


def insert_reservation(conn: sqlite3.Connection, reservation: dict) -> None:
    conn.execute(
        "INSERT INTO reservations (id, plan_id, need_id, assignment_id, start_at, end_at, extra_minutes,"
        " cost_grosz, status) VALUES (:id, :plan_id, :need_id, :assignment_id, :start_at, :end_at,"
        " :extra_minutes, :cost_grosz, 'ACTIVE')",
        reservation,
    )


def get_reservation_for_assignment(conn: sqlite3.Connection, assignment_id: str) -> sqlite3.Row | None:
    return conn.execute(
        "SELECT * FROM reservations WHERE assignment_id = ? ORDER BY rowid DESC", (assignment_id,)
    ).fetchone()


def release_reservation(conn: sqlite3.Connection, assignment_id: str) -> None:
    conn.execute(
        "UPDATE reservations SET status = 'RELEASED' WHERE assignment_id = ? AND status = 'ACTIVE'",
        (assignment_id,),
    )


def set_need_status(conn: sqlite3.Connection, need_id: str, status: str) -> None:
    """Zmiana stanu przez system (rezerwacja/zwolnienie), nie edycja autora: wersja bez zmian."""
    conn.execute("UPDATE needs SET status = ? WHERE id = ?", (status, need_id))


def set_follow_up_consent(
    conn: sqlite3.Connection, *, user_id: str, other_user_id: str, assignment_id: str, opt_in: bool, at: str
) -> None:
    """Prywatna zgoda jednej osoby na kolejny kontakt po zakończonej fuzji (§5); można ją wycofać."""
    conn.execute(
        "INSERT INTO follow_up_consents (user_id, other_user_id, completed_assignment_id, opt_in, updated_at)"
        " VALUES (?, ?, ?, ?, ?)"
        " ON CONFLICT (user_id, completed_assignment_id)"
        " DO UPDATE SET opt_in = excluded.opt_in, updated_at = excluded.updated_at",
        (user_id, other_user_id, assignment_id, int(opt_in), at),
    )


def list_follow_up_consents(conn: sqlite3.Connection, user_id: str) -> list[sqlite3.Row]:
    """Wyłącznie zgody tej osoby. Zgody drugiej strony nie wychodzą z bazy do API (T12)."""
    return conn.execute(
        "SELECT * FROM follow_up_consents WHERE user_id = ? ORDER BY updated_at, completed_assignment_id",
        (user_id,),
    ).fetchall()


def has_opted_in(conn: sqlite3.Connection, user_id: str, assignment_id: str) -> bool:
    row = conn.execute(
        "SELECT opt_in FROM follow_up_consents WHERE user_id = ? AND completed_assignment_id = ?",
        (user_id, assignment_id),
    ).fetchone()
    return bool(row and row["opt_in"])
