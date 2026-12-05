"""SQL zakładki Projekty (P1, §3.4). Bez logiki silnika: projekty nie wpływają na Fusion Engine."""

from __future__ import annotations

import json
import sqlite3

ACTIVE = ("PENDING", "ACCEPTED")


def get(conn: sqlite3.Connection, project_id: str) -> sqlite3.Row | None:
    return conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()


def list_for_community(
    conn: sqlite3.Connection, community_id: str, category: str | None
) -> list[sqlite3.Row]:
    sql = "SELECT * FROM projects WHERE community_id = ?"
    params: list[str] = [community_id]
    if category is not None:
        sql += " AND category = ?"
        params.append(category)
    return conn.execute(sql + " ORDER BY created_at DESC, id", params).fetchall()


def insert(conn: sqlite3.Connection, row: dict) -> None:
    conn.execute(
        "INSERT INTO projects (id, owner_id, community_id, category, title, description, looking_for,"
        " spots, weekly_hours, place_id, status, created_at)"
        " VALUES (:id, :owner_id, :community_id, :category, :title, :description, :looking_for,"
        " :spots, :weekly_hours, :place_id, 'OPEN', :created_at)",
        {**row, "looking_for": json.dumps(row["looking_for"], ensure_ascii=False)},
    )


def requests_for(conn: sqlite3.Connection, project_id: str) -> list[sqlite3.Row]:
    return conn.execute(
        "SELECT * FROM project_requests WHERE project_id = ? ORDER BY created_at, id", (project_id,)
    ).fetchall()


def get_request(conn: sqlite3.Connection, request_id: str) -> sqlite3.Row | None:
    return conn.execute("SELECT * FROM project_requests WHERE id = ?", (request_id,)).fetchone()


def active_request(conn: sqlite3.Connection, project_id: str, user_id: str) -> sqlite3.Row | None:
    return conn.execute(
        "SELECT * FROM project_requests WHERE project_id = ? AND user_id = ? AND status IN (?, ?)",
        (project_id, user_id, *ACTIVE),
    ).fetchone()


def accepted_count(conn: sqlite3.Connection, project_id: str) -> int:
    return conn.execute(
        "SELECT COUNT(*) FROM project_requests WHERE project_id = ? AND status = 'ACCEPTED'", (project_id,)
    ).fetchone()[0]


def insert_request(conn: sqlite3.Connection, row: dict) -> None:
    conn.execute(
        "INSERT INTO project_requests (id, project_id, user_id, message, skills, status, created_at)"
        " VALUES (:id, :project_id, :user_id, :message, :skills, 'PENDING', :created_at)",
        {**row, "skills": json.dumps(row["skills"], ensure_ascii=False)},
    )


def set_request_status(conn: sqlite3.Connection, request_id: str, status: str, at: str) -> None:
    conn.execute(
        "UPDATE project_requests SET status = ?, decided_at = ? WHERE id = ?", (status, at, request_id)
    )
