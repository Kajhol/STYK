"""Plany: publikacja, zmiana, odczyt i dopasowania (contract: /api/plans...).

- ``accept_until = min(created_at + ttl_minutes, start_at)`` liczy serwer (§4.5).
- Along: koniec trasy bazowej liczy graf kampusu (nie podaje go użytkownik). Together: ``base_end_at``
  podaje gospodarz (do kontraktu jako pole opcjonalne, osobny PR).
- ``GET /plans/{id}/matches`` widzi tylko gospodarz: lista cudzych potrzeb to jego radar,
  nie publiczny katalog.
"""

from __future__ import annotations

import secrets
from dataclasses import replace
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from app import clock, db
from app.api import matching, serialize
from app.api.deps import Actor, Conn
from app.api.errors import forbidden, not_found, validation_error, version_conflict
from app.api.validation import Fields
from app.db import store
from app.engine.model import Mode, Plan, PlanStatus, PlanStop

router = APIRouter(prefix="/plans", tags=["plans"])

MAX_BUDGET = 60
BUDGET_MESSAGE = "Limit od 0 do 60 minut."


class PlanCreate(BaseModel):
    mode: Mode
    preset_id: str | None = None
    title: str
    start_at: str
    place_ids: list[str]
    capability_tags: list[str]
    extra_budget_minutes: int
    ttl_minutes: int = 15
    max_requests: int = 3
    max_cost_grosz: int = 0
    conditions: list[str] = Field(default_factory=list)
    base_end_at: str | None = None  # wymagane dla Together
    allowed_detour_place_ids: list[str] = Field(default_factory=list)


class PlanPatch(BaseModel):
    version: int
    title: str | None = None
    extra_budget_minutes: int | None = None
    max_requests: int | None = None
    max_cost_grosz: int | None = None
    allowed_detour_place_ids: list[str] | None = None
    conditions: list[str] | None = None
    status: PlanStatus | None = None  # tylko CANCELLED


def _load(conn, plan_id: str, actor) -> Plan:
    plan = store.get_plan(conn, plan_id)
    if plan is None or plan.community_id != actor.community_id:
        raise not_found("Nie ma takiego planu.")
    return plan


def _check_conditions(fields: Fields, conditions: list[str] | None) -> None:
    if conditions is None:
        return
    fields.check(len(conditions) <= 6, "conditions", "Maksymalnie 6 warunków.")
    fields.check(
        all(0 < len(c.strip()) <= 120 for c in conditions), "conditions", "Każdy warunek: od 1 do 120 znaków."
    )


@router.post("", status_code=201)
def create_plan(body: PlanCreate, actor: Actor, conn: Conn) -> dict:
    now = clock.now()
    fields = Fields()
    title = fields.text("title", body.title, "Napisz, co i tak robisz.")
    start_at = fields.time("start_at", body.start_at)
    if start_at is not None:
        fields.check(start_at >= now - timedelta(minutes=1), "start_at", "Start nie może być w przeszłości.")
        fields.check(
            start_at <= now + timedelta(days=7), "start_at", "Plan może zaczynać się najpóźniej za 7 dni."
        )
    fields.between("extra_budget_minutes", body.extra_budget_minutes, 0, MAX_BUDGET, BUDGET_MESSAGE)
    fields.between("ttl_minutes", body.ttl_minutes, 1, 12 * 60, "Czas na dołączenie od 1 min do 12 godz.")
    fields.between("max_requests", body.max_requests, 1, 8, "Od 1 do 8 osób.")
    fields.between("max_cost_grosz", body.max_cost_grosz, 0, 100_000, "Limit kosztu od 0 do 1000 zł.")
    _check_conditions(fields, body.conditions)

    places = {place.id for place in store.list_places(conn, actor.community_id)}
    place_ids = body.place_ids
    if fields.check(
        bool(place_ids) and all(p in places for p in place_ids),
        "place_ids",
        "Wybierz publiczne punkty kampusu.",
    ):
        if body.mode is Mode.TOGETHER:
            fields.check(len(place_ids) == 1, "place_ids", "Wspólna czynność odbywa się w jednym punkcie.")
        else:
            fields.check(
                len(place_ids) >= 2 and all(a != b for a, b in zip(place_ids, place_ids[1:], strict=False)),
                "place_ids",
                "Trasa to co najmniej dwa różne kolejne punkty.",
            )
    fields.check(
        all(p in places for p in body.allowed_detour_place_ids),
        "allowed_detour_place_ids",
        "Wybierz publiczne punkty kampusu.",
    )

    action_tag = "wlasny"
    if body.preset_id is not None:
        preset = next((p for p in store.list_presets(conn) if p["id"] == body.preset_id), None)
        if fields.check(preset is not None, "preset_id", "Nie ma takiej gotowej czynności."):
            fields.check(preset["mode"] == body.mode.value, "mode", "Ta gotowa czynność ma inny tryb.")
            action_tag = preset["id"]

    catalog = store.capability_catalog(conn)
    tags = list(dict.fromkeys(body.capability_tags))
    fields.check(bool(tags), "capability_tags", "Wybierz, w czym możesz pomóc.")
    fields.check(
        all(tag in catalog for tag in tags), "capability_tags", "Nieznana zdolność. Wybierz z listy."
    )
    fields.raise_if_any()

    # Koniec bazowej czynności: Along z grafu kampusu, Together od gospodarza.
    if body.mode is Mode.ALONG:
        minutes = store.load_graph(conn).route_minutes(place_ids)
        if minutes is None:
            fields.add("place_ids", "Między tymi punktami nie ma przejścia na schemacie kampusu.")
        base_end_at = start_at + timedelta(minutes=minutes or 0)
    else:
        base_end_at = fields.time("base_end_at", body.base_end_at)
        if base_end_at is None:
            fields.add("base_end_at", "Podaj, do której robisz swoje.")
        else:
            fields.check(
                start_at < base_end_at <= start_at + timedelta(hours=12),
                "base_end_at",
                "Koniec po starcie, najwyżej 12 godz. później.",
            )
    fields.raise_if_any()

    plan = Plan(
        id=f"plan_{secrets.token_hex(4)}",
        host_id=actor.id,
        community_id=actor.community_id,
        mode=body.mode,
        action_tag=action_tag,
        title=title,
        created_at=now,
        start_at=start_at,
        base_end_at=base_end_at,
        accept_until=min(now + timedelta(minutes=body.ttl_minutes), start_at),
        extra_budget_minutes=body.extra_budget_minutes,
        max_requests=body.max_requests,
        max_cost_grosz=body.max_cost_grosz,
        stops=tuple(PlanStop(place, index) for index, place in enumerate(place_ids)),
        capabilities=tuple(catalog[tag] for tag in tags),
        allowed_detour_place_ids=frozenset(body.allowed_detour_place_ids),
        conditions=tuple(c.strip() for c in body.conditions),
    )
    with db.transaction(conn):
        store.insert_plan(conn, plan)
    return {"plan": serialize.plan_json(plan, store.load_world(conn, plan.community_id), now)}


@router.get("/{plan_id}")
def get_plan(plan_id: str, actor: Actor, conn: Conn) -> dict:
    plan = _load(conn, plan_id, actor)
    return {"plan": serialize.plan_json(plan, store.load_world(conn, plan.community_id), clock.now())}


@router.patch("/{plan_id}")
def patch_plan(plan_id: str, body: PlanPatch, actor: Actor, conn: Conn) -> dict:
    now = clock.now()
    with db.transaction(conn):
        plan = _load(conn, plan_id, actor)
        if plan.host_id != actor.id:
            raise forbidden("Ten plan może zmienić tylko jego autor.")
        if body.version != plan.version:
            raise version_conflict(plan.version)
        if plan.status in (PlanStatus.COMPLETED, PlanStatus.CANCELLED):
            raise validation_error({"status": "Ten plan jest już zakończony albo anulowany."})

        fields = Fields()
        changes: dict = {}
        if body.title is not None:
            changes["title"] = fields.text("title", body.title, "Napisz, co i tak robisz.")
        fields.between("extra_budget_minutes", body.extra_budget_minutes, 0, MAX_BUDGET, BUDGET_MESSAGE)
        fields.between("max_requests", body.max_requests, 1, 8, "Od 1 do 8 osób.")
        fields.between("max_cost_grosz", body.max_cost_grosz, 0, 100_000, "Limit kosztu od 0 do 1000 zł.")
        if body.allowed_detour_place_ids is not None:
            places = {place.id for place in store.list_places(conn, actor.community_id)}
            fields.check(
                all(p in places for p in body.allowed_detour_place_ids),
                "allowed_detour_place_ids",
                "Wybierz publiczne punkty kampusu.",
            )
        _check_conditions(fields, body.conditions)
        if body.status is not None:
            fields.check(body.status is PlanStatus.CANCELLED, "status", "Plan możesz tylko anulować.")
        # Potwierdzone rezerwacje zostają: limitów nie da się obniżyć poniżej tego, co już zajęte.
        reserved = store.load_world(conn, plan.community_id).active_reservations(plan_id=plan.id)
        if body.extra_budget_minutes is not None:
            used = sum(r.extra_minutes for r in reserved)
            fields.check(
                body.extra_budget_minutes >= used,
                "extra_budget_minutes",
                f"Potwierdzone fuzje zajmują już {used} min.",
            )
        if body.max_requests is not None:
            fields.check(
                body.max_requests >= len(reserved),
                "max_requests",
                f"Masz już {len(reserved)} potwierdzone osoby.",
            )
        fields.raise_if_any()

        for name in ("extra_budget_minutes", "max_requests", "max_cost_grosz", "status"):
            if getattr(body, name) is not None:
                changes[name] = getattr(body, name)
        if body.allowed_detour_place_ids is not None:
            changes["allowed_detour_place_ids"] = frozenset(body.allowed_detour_place_ids)
        if body.conditions is not None:
            changes["conditions"] = tuple(c.strip() for c in body.conditions)
        try:
            plan = store.update_plan(conn, replace(plan, **changes), body.version)
        except store.VersionConflict as conflict:
            raise version_conflict(conflict.current_version) from None
    return {"plan": serialize.plan_json(plan, store.load_world(conn, plan.community_id), now)}


@router.get("/{plan_id}/matches")
def plan_matches(
    plan_id: str,
    actor: Actor,
    conn: Conn,
    extra_budget_minutes: Annotated[int | None, Query()] = None,
    need_ids: Annotated[str | None, Query()] = None,
) -> dict:
    plan = _load(conn, plan_id, actor)
    if plan.host_id != actor.id:
        raise forbidden("Dopasowania planu widzi tylko jego autor.")
    fields = Fields()
    fields.between("extra_budget_minutes", extra_budget_minutes, 0, MAX_BUDGET, BUDGET_MESSAGE)
    fields.raise_if_any()
    chosen = [n for n in need_ids.split(",") if n] if need_ids is not None else None
    return matching.plan_matches(
        conn, plan, clock.now(), budget_minutes=extra_budget_minutes, need_ids=chosen
    )
