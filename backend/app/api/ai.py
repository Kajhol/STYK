"""Asystent AI: szkic (AI-1), ukryte zasoby (AI-2), wyjaśnienie (AI-3), „prawie pasuje” (AI-4), nawyki.

Patrz app/ai.

- Odpowiedzi to podpowiedzi do potwierdzenia: nic nie jest zapisywane, nic nie zmienia dopasowań.
- ``source`` mówi uczciwie, czy podpowiedź dał LLM (``llm``), czy reguły (``rules``, także bez klucza).
- Endpointy do opisania w contract/ osobnym PR-em.
"""

from __future__ import annotations

import sqlite3
from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from app import clock
from app.ai import llm
from app.ai.catalog import Catalog, build_catalog
from app.ai.draft import NeedDraft, draft_variants
from app.ai.explain import explain
from app.ai.habits import WINDOW, habits
from app.ai.near import near_misses
from app.ai.offers import offer_hints
from app.api import matching, serialize
from app.api.deps import Actor, Conn
from app.api.errors import forbidden, not_found
from app.api.validation import Fields
from app.db import store
from app.engine.model import Plan, User

router = APIRouter(prefix="/ai", tags=["ai"])

TEXT_LENGTH = 300


class NeedDraftRequest(BaseModel):
    text: str


class PlanHintsRequest(BaseModel):
    text: str
    preset_id: str | None = None
    capability_tags: list[str] = Field(default_factory=list)


def _catalog(conn: sqlite3.Connection, community_id: str) -> Catalog:
    return build_catalog(
        store.list_presets(conn),
        store.list_places(conn, community_id),
        store.capability_catalog(conn),
        store.load_world(conn, community_id).tag_requirements,
    )


def _completer() -> llm.JsonCompleter | None:
    return llm.complete_json if llm.enabled() else None


def _draft_json(draft: NeedDraft) -> dict:
    return {
        "title": draft.title,
        "required_tags": list(draft.required_tags),
        "allowed_modes": [mode.value for mode in draft.allowed_modes],
        "service_place_id": draft.service_place_id,
        "handover_place_id": draft.handover_place_id,
        "earliest_at": serialize.iso(draft.earliest_at),
        "deadline_at": serialize.iso(draft.deadline_at),
        "service_minutes": draft.service_minutes,
        "max_cost_grosz": draft.max_cost_grosz,
    }


@router.post("/need-draft")
def need_draft(body: NeedDraftRequest, actor: Actor, conn: Conn) -> dict:
    """Do 3 propozycji (A/B/C) do wyboru; pierwsza jest też w ``draft`` dla zgodności wstecz."""
    fields = Fields()
    text = fields.text("text", body.text, "Opisz, czego potrzebujesz.", max_length=TEXT_LENGTH)
    fields.raise_if_any()
    drafts = draft_variants(text, _catalog(conn, actor.community_id), clock.now(), _completer())
    best = drafts[0]
    return {
        "draft": _draft_json(best),
        "filled_by": best.filled_by,
        "source": best.source,
        "variants": [
            {"draft": _draft_json(draft), "filled_by": draft.filled_by, "source": draft.source}
            for draft in drafts
        ],
        "confirm_required": True,
    }


@router.post("/plan-hints")
def plan_hints(body: PlanHintsRequest, actor: Actor, conn: Conn) -> dict:
    fields = Fields()
    text = fields.text("text", body.text, "Opisz, co i tak robisz.", max_length=TEXT_LENGTH)
    fields.raise_if_any()
    result = offer_hints(
        text, body.capability_tags, _catalog(conn, actor.community_id), body.preset_id, _completer()
    )
    return {
        "hints": [
            {
                "tag": hint.tag,
                "label": hint.label,
                "type": hint.type.value,
                "conditions": hint.conditions,
                "reason": hint.reason,
            }
            for hint in result.hints
        ],
        "source": result.source,
        "confirm_required": True,
    }


def _own_plan(conn: sqlite3.Connection, plan_id: str, actor: User) -> Plan:
    plan = store.get_plan(conn, plan_id)
    if plan is None or plan.community_id != actor.community_id:
        raise not_found("Nie ma takiego planu.")
    if plan.host_id != actor.id:
        raise forbidden("Dopasowania planu widzi tylko jego autor.")
    return plan


@router.get("/plans/{plan_id}/explanation")
def plan_explanation(
    plan_id: str,
    actor: Actor,
    conn: Conn,
    extra_budget_minutes: Annotated[int | None, Query(ge=0, le=60)] = None,
) -> dict:
    """Wynik dopasowania jednym zdaniem. Liczby pochodzą z silnika; LLM tylko je opowiada."""
    plan = _own_plan(conn, plan_id, actor)
    matches = matching.plan_matches(conn, plan, clock.now(), budget_minutes=extra_budget_minutes)
    result = explain(matches, _completer())
    return {"text": result.text, "source": result.source, "estimated": True}


@router.get("/plans/{plan_id}/near-misses")
def plan_near_misses(plan_id: str, actor: Actor, conn: Conn) -> dict:
    """Potrzeby różniące się od planu tylko podobnym tagiem. To nie są dopasowania: wymagają uzgodnienia."""
    plan = _own_plan(conn, plan_id, actor)
    now = clock.now()
    world = store.load_world(conn, plan.community_id)
    found = near_misses(plan, store.list_needs(conn, plan.community_id), world, now)
    return {
        "near_misses": [
            {
                "need": serialize.need_json(item.need, world, now),
                "missing_tags": list(item.missing),
                "similar_tags": list(item.similar_to),
                "reasons": list(item.reasons),
            }
            for item in found
        ],
        "requires_agreement": True,
        "counts_as_match": False,
    }


@router.get("/habits")
def my_habits(actor: Actor, conn: Conn) -> dict:
    """Powtarzalne wpisy aktora z ostatnich 7 dni („znowu wydruk?”). Tylko własna historia, bez LLM."""
    now = clock.now()
    since = now - WINDOW
    world = store.load_world(conn, actor.community_id)
    presets = {preset["id"] for preset in store.list_presets(conn)}
    found = habits(
        store.list_own_needs_since(conn, actor.id, since),
        store.list_own_plans_since(conn, actor.id, since),
        now,
    )
    return {
        "habits": [
            {
                "kind": habit.kind,
                "count": habit.count,
                "last_at": serialize.iso(habit.last_at),
                "need": serialize.need_json(habit.need, world, now) if habit.need else None,
                "plan": (
                    {
                        "title": habit.plan.title,
                        "action_tag": habit.plan.action_tag,
                        "preset_id": habit.plan.action_tag if habit.plan.action_tag in presets else None,
                    }
                    if habit.plan
                    else None
                ),
            }
            for habit in found
        ],
        "window_days": WINDOW.days,
    }
