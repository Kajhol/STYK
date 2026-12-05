"""Potrzeby: zgłoszenie, zmiana i pasujące plany (contract: /api/needs...).

Potrzeba bez pasującego planu czeka w puli (``plans: []``), bez sztucznego matcha (§4.1).
Gdy ktoś później opublikuje pasujący plan, ta sama potrzeba pojawi się w jego dopasowaniach (T01).
"""

from __future__ import annotations

import secrets
from dataclasses import replace

from fastapi import APIRouter
from pydantic import BaseModel

from app import clock, db
from app.api import matching, serialize
from app.api.deps import Actor, Conn
from app.api.errors import ApiError, forbidden, not_found, validation_error, version_conflict
from app.api.validation import TAG_PATTERN, Fields
from app.db import store
from app.engine.model import Mode, Need, NeedStatus

router = APIRouter(prefix="/needs", tags=["needs"])


class NeedCreate(BaseModel):
    title: str
    required_tags: list[str]
    allowed_modes: list[Mode]
    service_place_id: str
    handover_place_id: str | None = None
    earliest_at: str
    deadline_at: str
    service_minutes: int
    quantity: int = 1
    estimated_cost_grosz: int = 0
    max_cost_grosz: int = 0


class NeedPatch(BaseModel):
    version: int
    title: str | None = None
    earliest_at: str | None = None
    deadline_at: str | None = None
    service_minutes: int | None = None
    estimated_cost_grosz: int | None = None
    max_cost_grosz: int | None = None
    status: NeedStatus | None = None  # tylko CANCELLED


def _check_times_and_costs(fields: Fields, need_like: dict, now) -> None:
    earliest, deadline = need_like["earliest_at"], need_like["deadline_at"]
    if earliest is not None and deadline is not None:
        fields.check(deadline > earliest, "deadline_at", "Termin musi być po „od kiedy”.")
        fields.check(deadline > now, "deadline_at", "Ten termin już minął.")
    fields.between("service_minutes", need_like["service_minutes"], 1, 240, "Od 1 do 240 minut.")
    fields.between("estimated_cost_grosz", need_like["estimated_cost_grosz"], 0, 100_000, "Od 0 do 1000 zł.")
    fields.between("max_cost_grosz", need_like["max_cost_grosz"], 0, 100_000, "Od 0 do 1000 zł.")
    fields.check(
        need_like["estimated_cost_grosz"] <= need_like["max_cost_grosz"],
        "estimated_cost_grosz",
        "Szacowany koszt przekracza Twój limit.",
    )


def _load_own(conn, need_id: str, actor) -> Need:
    need = store.get_need(conn, need_id)
    if need is None or need.community_id != actor.community_id:
        raise not_found("Nie ma takiej potrzeby.")
    if need.requester_id != actor.id:
        raise forbidden("Tę potrzebę widzi i zmienia tylko jej autor.")
    return need


@router.post("", status_code=201)
def create_need(body: NeedCreate, actor: Actor, conn: Conn) -> dict:
    now = clock.now()
    fields = Fields()
    title = fields.text("title", body.title, "Opisz, czego potrzebujesz.")
    tags = sorted(set(body.required_tags))
    fields.check(bool(tags), "required_tags", "Wybierz, czego dotyczy potrzeba.")
    fields.check(all(TAG_PATTERN.match(tag) for tag in tags), "required_tags", "Nieprawidłowy tag.")
    fields.check(bool(body.allowed_modes), "allowed_modes", "Wybierz: po drodze, razem albo oba.")
    places = {place.id for place in store.list_places(conn, actor.community_id)}
    fields.check(body.service_place_id in places, "service_place_id", "Wybierz publiczny punkt kampusu.")
    fields.check(
        body.handover_place_id is None or body.handover_place_id in places,
        "handover_place_id",
        "Wybierz publiczny punkt kampusu.",
    )
    fields.between("quantity", body.quantity, 1, 10, "Od 1 do 10.")
    earliest_at = fields.time("earliest_at", body.earliest_at)
    deadline_at = fields.time("deadline_at", body.deadline_at)
    _check_times_and_costs(
        fields, body.model_dump() | {"earliest_at": earliest_at, "deadline_at": deadline_at}, now
    )
    fields.raise_if_any()

    need = Need(
        id=f"need_{secrets.token_hex(4)}",
        requester_id=actor.id,
        community_id=actor.community_id,
        title=title,
        required_tags=frozenset(tags),
        allowed_modes=frozenset(body.allowed_modes),
        service_place_id=body.service_place_id,
        handover_place_id=body.handover_place_id,
        earliest_at=earliest_at,
        deadline_at=deadline_at,
        service_minutes=body.service_minutes,
        quantity=body.quantity,
        estimated_cost_grosz=body.estimated_cost_grosz,
        max_cost_grosz=body.max_cost_grosz,
    )
    with db.transaction(conn):
        store.insert_need(conn, need)
    return {"need": serialize.need_json(need, store.load_world(conn, need.community_id), now)}


@router.patch("/{need_id}")
def patch_need(need_id: str, body: NeedPatch, actor: Actor, conn: Conn) -> dict:
    now = clock.now()
    with db.transaction(conn):
        need = _load_own(conn, need_id, actor)
        if body.version != need.version:
            raise version_conflict(need.version)
        if need.status is NeedStatus.RESERVED:
            raise ApiError(409, "NEED_RESERVED", "Ta potrzeba ma już potwierdzoną fuzję.")
        if need.status is not NeedStatus.OPEN:
            raise validation_error({"status": "Ta potrzeba jest już zamknięta."})

        fields = Fields()
        changes: dict = {}
        if body.title is not None:
            changes["title"] = fields.text("title", body.title, "Opisz, czego potrzebujesz.")
        for name in ("earliest_at", "deadline_at"):
            value = fields.time(name, getattr(body, name))
            if value is not None:
                changes[name] = value
        for name in ("service_minutes", "estimated_cost_grosz", "max_cost_grosz"):
            if getattr(body, name) is not None:
                changes[name] = getattr(body, name)
        if body.status is not None:
            if fields.check(body.status is NeedStatus.CANCELLED, "status", "Potrzebę możesz tylko anulować."):
                changes["status"] = NeedStatus.CANCELLED
        merged = {
            name: changes.get(name, getattr(need, name))
            for name in (
                "earliest_at",
                "deadline_at",
                "service_minutes",
                "estimated_cost_grosz",
                "max_cost_grosz",
            )
        }
        if body.status is None:
            _check_times_and_costs(fields, merged, now)
        fields.raise_if_any()
        try:
            need = store.update_need(conn, replace(need, **changes), body.version)
        except store.VersionConflict as conflict:
            raise version_conflict(conflict.current_version) from None
    return {"need": serialize.need_json(need, store.load_world(conn, need.community_id), now)}


@router.get("/{need_id}/matches")
def need_matches(need_id: str, actor: Actor, conn: Conn) -> dict:
    need = _load_own(conn, need_id, actor)
    return matching.need_matches(conn, need, clock.now())
