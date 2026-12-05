"""Zakładka Projekty: szukam ludzi do projektu (contract: /api/projects..., FUSION_Concept §3.4, P1).

Zasady:
- to nie jest silnik dopasowań: bez delty, tras, TTL i rankingów; nic tu nie wpływa na Fusion Engine;
- zgłoszenie widzi tylko autor projektu i osoba zgłaszająca; inni nie wiedzą, kto się zgłosił ani komu
  odmówiono (brak publicznych list „kto odmówił”);
- autor decyduje przy każdym zgłoszeniu osobno, odmowa bez konsekwencji, zgłoszenie można wycofać;
- ponowne kliknięcie „Zgłaszam się” zwraca to samo zgłoszenie (idempotencja, pilnuje też indeks w bazie);
- komplet miejsc (przyjęci >= ``spots``) zamyka zgłoszenia; status ``FULL`` wynika z danych, nie z zapisu;
- wiadomość bez danych kontaktowych (e-mail, telefon): kontakt dopiero przez punkt spotkań po przyjęciu.
"""

from __future__ import annotations

import json
import re
import secrets
import sqlite3
from typing import Literal

from fastapi import APIRouter, Response
from pydantic import BaseModel, Field

from app import clock, db
from app.api import serialize
from app.api.deps import Actor, Conn
from app.api.errors import ApiError, forbidden, not_found
from app.api.validation import Fields
from app.db import projects, store
from app.engine.model import User, World

router = APIRouter(tags=["projects"])

Category = Literal["cad", "programowanie", "elektronika"]

PROJECT_NOT_FOUND = "Nie ma takiego projektu."
REQUEST_NOT_FOUND = "Nie ma takiego zgłoszenia."
FULL_MESSAGE = "Autor ma już komplet osób. Zgłoszenia są zamknięte."
CONTACT_MESSAGE = "Bez e-maila i numeru telefonu. Kontakt będzie przez punkt spotkań po przyjęciu."
# Proste wzorce: wystarczą, żeby nie przepuścić oczywistego e-maila ani numeru telefonu w wiadomości.
EMAIL = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+")
PHONE = re.compile(r"(?:\+?\d[\s-]?){9,}")


class ProjectCreate(BaseModel):
    category: Category
    title: str
    description: str = ""
    looking_for: list[str]
    spots: int
    weekly_hours: int
    place_id: str


class JoinRequestCreate(BaseModel):
    message: str = ""
    skills: list[str] = Field(default_factory=list)


# --- serializacja ---------------------------------------------------------------------------


def _status(row: sqlite3.Row, members: int) -> str:
    if row["status"] == "OPEN" and members >= row["spots"]:
        return "FULL"
    return row["status"]


def _request_json(row: sqlite3.Row, world: World) -> dict:
    return {
        "id": row["id"],
        "project_id": row["project_id"],
        "user": serialize.person(row["user_id"], world),
        "message": row["message"],
        "skills": json.loads(row["skills"]),
        "status": row["status"],
        "created_at": serialize.iso(clock.parse_iso(row["created_at"])),
        "decided_at": serialize.iso(clock.parse_iso(row["decided_at"])) if row["decided_at"] else None,
    }


def _project_json(conn: sqlite3.Connection, row: sqlite3.Row, world: World) -> dict:
    accepted = [r for r in projects.requests_for(conn, row["id"]) if r["status"] == "ACCEPTED"]
    return {
        "id": row["id"],
        "owner": serialize.person(row["owner_id"], world),
        "category": row["category"],
        "title": row["title"],
        "description": row["description"],
        "looking_for": json.loads(row["looking_for"]),
        "spots": row["spots"],
        "weekly_hours": row["weekly_hours"],
        "weekly_hours_estimated": True,
        "place_id": row["place_id"],
        "place": serialize.place_json(world.places[row["place_id"]]),
        "members": [serialize.person(r["user_id"], world) for r in accepted],
        "status": _status(row, len(accepted)),
        "created_at": serialize.iso(clock.parse_iso(row["created_at"])),
    }


def _view(conn: sqlite3.Connection, row: sqlite3.Row, actor: User, world: World) -> dict:
    """Projekt z perspektywy aktora: autor widzi zgłoszenia, inni tylko swoje."""
    requests = [r for r in projects.requests_for(conn, row["id"]) if r["status"] != "WITHDRAWN"]
    mine = [r for r in requests if r["user_id"] == actor.id]
    is_owner = row["owner_id"] == actor.id
    return {
        "project": _project_json(conn, row, world),
        "my_request": None if is_owner or not mine else _request_json(mine[-1], world),
        "requests": [_request_json(r, world) for r in requests] if is_owner else [],
    }


# --- wspólne sprawdzenia --------------------------------------------------------------------


def _load_project(conn: sqlite3.Connection, project_id: str, actor: User) -> sqlite3.Row:
    row = projects.get(conn, project_id)
    if row is None or row["community_id"] != actor.community_id:
        raise not_found(PROJECT_NOT_FOUND)
    return row


def _load_request(conn: sqlite3.Connection, request_id: str, actor: User) -> tuple[sqlite3.Row, sqlite3.Row]:
    request = projects.get_request(conn, request_id)
    if request is None:
        raise not_found(REQUEST_NOT_FOUND)
    project = _load_project(conn, request["project_id"], actor)
    # Zgłoszenie istnieje tylko dla autora projektu i osoby zgłaszającej; reszta dostaje 404, nie 403.
    if actor.id not in (project["owner_id"], request["user_id"]):
        raise not_found(REQUEST_NOT_FOUND)
    return request, project


def _clean_list(values: list[str]) -> list[str]:
    return list(dict.fromkeys(v.strip() for v in values if v.strip()))


# --- endpointy ------------------------------------------------------------------------------


@router.get("/projects")
def list_projects(actor: Actor, conn: Conn, category: Category | None = None) -> dict:
    world = store.load_world(conn, actor.community_id)
    rows = projects.list_for_community(conn, actor.community_id, category)
    return {"projects": [_view(conn, row, actor, world) for row in rows]}


@router.get("/projects/{project_id}")
def get_project(project_id: str, actor: Actor, conn: Conn) -> dict:
    world = store.load_world(conn, actor.community_id)
    return {"project": _view(conn, _load_project(conn, project_id, actor), actor, world)}


@router.post("/projects", status_code=201)
def create_project(body: ProjectCreate, actor: Actor, conn: Conn) -> dict:
    fields = Fields()
    title = fields.text("title", body.title, "Nazwij projekt.")
    description = (body.description or "").strip()
    fields.check(len(description) <= 1000, "description", "Maksymalnie 1000 znaków.")
    looking_for = _clean_list(body.looking_for)
    fields.check(bool(looking_for), "looking_for", "Wpisz przynajmniej jedną umiejętność, której szukasz.")
    fields.check(len(looking_for) <= 8, "looking_for", "Maksymalnie 8 umiejętności.")
    fields.check(all(len(s) <= 60 for s in looking_for), "looking_for", "Każda umiejętność: do 60 znaków.")
    fields.between("spots", body.spots, 1, 10, "Od 1 do 10 osób.")
    fields.between("weekly_hours", body.weekly_hours, 1, 40, "Od 1 do 40 godzin w tygodniu (szacunek).")
    places = {place.id for place in store.list_places(conn, actor.community_id)}
    fields.check(body.place_id in places, "place_id", "Wybierz publiczny punkt kampusu.")
    fields.raise_if_any()

    project_id = f"proj_{secrets.token_hex(4)}"
    with db.transaction(conn):
        projects.insert(
            conn,
            {
                "id": project_id,
                "owner_id": actor.id,
                "community_id": actor.community_id,
                "category": body.category,
                "title": title,
                "description": description,
                "looking_for": looking_for,
                "spots": body.spots,
                "weekly_hours": body.weekly_hours,
                "place_id": body.place_id,
                "created_at": clock.to_iso(clock.now()),
            },
        )
    world = store.load_world(conn, actor.community_id)
    return {"project": _project_json(conn, projects.get(conn, project_id), world)}


@router.post("/projects/{project_id}/requests", status_code=201)
def request_to_join(
    project_id: str, body: JoinRequestCreate, actor: Actor, conn: Conn, response: Response
) -> dict:
    with db.transaction(conn):
        project = _load_project(conn, project_id, actor)
        if project["owner_id"] == actor.id:
            raise ApiError(409, "OWN_PROJECT", "To Twój projekt. Zgłoszenia rozpatrujesz jako autor.")
        existing = projects.active_request(conn, project_id, actor.id)
        if existing is not None:
            # Drugie kliknięcie: to samo zgłoszenie, bez duplikatu i bez zmiany treści.
            response.status_code = 200
            request_id = existing["id"]
        else:
            if project["status"] != "OPEN" or projects.accepted_count(conn, project_id) >= project["spots"]:
                raise ApiError(409, "PROJECT_FULL", FULL_MESSAGE)
            fields = Fields()
            message = (body.message or "").strip()
            fields.check(len(message) <= 300, "message", "Maksymalnie 300 znaków.")
            fields.check(not EMAIL.search(message) and not PHONE.search(message), "message", CONTACT_MESSAGE)
            skills = _clean_list(body.skills)
            looking_for = json.loads(project["looking_for"])
            fields.check(bool(skills), "skills", "Zaznacz, co możesz wnieść.")
            fields.check(all(s in looking_for for s in skills), "skills", "Wybierz z umiejętności projektu.")
            fields.raise_if_any()
            request_id = f"req_{secrets.token_hex(4)}"
            projects.insert_request(
                conn,
                {
                    "id": request_id,
                    "project_id": project_id,
                    "user_id": actor.id,
                    "message": message,
                    "skills": skills,
                    "created_at": clock.to_iso(clock.now()),
                },
            )
    world = store.load_world(conn, actor.community_id)
    return {"request": _request_json(projects.get_request(conn, request_id), world)}


@router.post("/project-requests/{request_id}/withdraw")
def withdraw_request(request_id: str, actor: Actor, conn: Conn) -> dict:
    with db.transaction(conn):
        request, _ = _load_request(conn, request_id, actor)
        if request["user_id"] != actor.id:
            raise forbidden("Zgłoszenie może wycofać tylko osoba, która je wysłała.")
        if request["status"] not in ("PENDING", "WITHDRAWN"):
            raise ApiError(409, "NOT_PENDING", "Można wycofać tylko zgłoszenie, które czeka na decyzję.")
        if request["status"] == "PENDING":
            projects.set_request_status(conn, request_id, "WITHDRAWN", clock.to_iso(clock.now()))
    world = store.load_world(conn, actor.community_id)
    return {"request": _request_json(projects.get_request(conn, request_id), world)}


def _decide(request_id: str, actor: User, conn: sqlite3.Connection, decision: str) -> dict:
    with db.transaction(conn):
        request, project = _load_request(conn, request_id, actor)
        if project["owner_id"] != actor.id:
            raise forbidden("O zgłoszeniach decyduje autor projektu.")
        if request["status"] != decision:  # ta sama decyzja drugi raz: bez zmian (idempotencja)
            if request["status"] != "PENDING":
                raise ApiError(409, "NOT_PENDING", "To zgłoszenie jest już rozpatrzone albo wycofane.")
            if decision == "ACCEPTED" and projects.accepted_count(conn, project["id"]) >= project["spots"]:
                raise ApiError(409, "PROJECT_FULL", "Projekt ma już komplet osób.")
            projects.set_request_status(conn, request_id, decision, clock.to_iso(clock.now()))
    world = store.load_world(conn, actor.community_id)
    return {"request": _request_json(projects.get_request(conn, request_id), world)}


@router.post("/project-requests/{request_id}/accept")
def accept_request(request_id: str, actor: Actor, conn: Conn) -> dict:
    return _decide(request_id, actor, conn, "ACCEPTED")


@router.post("/project-requests/{request_id}/decline")
def decline_request(request_id: str, actor: Actor, conn: Conn) -> dict:
    return _decide(request_id, actor, conn, "DECLINED")
