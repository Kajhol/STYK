"""Asystent AI: szkic potrzeby z opisu (AI-1) i ukryte zasoby planu (AI-2). Patrz app/ai/__init__.py.

- Odpowiedzi to podpowiedzi do potwierdzenia: nic nie jest zapisywane, nic nie zmienia dopasowań.
- ``source`` mówi uczciwie, czy podpowiedź dał LLM (``llm``), czy reguły (``rules``, także bez klucza).
- Endpointy do opisania w contract/ osobnym PR-em.
"""

from __future__ import annotations

import sqlite3

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app import clock
from app.ai import llm
from app.ai.catalog import Catalog, build_catalog
from app.ai.draft import draft_need
from app.ai.offers import offer_hints
from app.api import serialize
from app.api.deps import Actor, Conn
from app.api.validation import Fields
from app.db import store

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


@router.post("/need-draft")
def need_draft(body: NeedDraftRequest, actor: Actor, conn: Conn) -> dict:
    fields = Fields()
    text = fields.text("text", body.text, "Opisz, czego potrzebujesz.", max_length=TEXT_LENGTH)
    fields.raise_if_any()
    draft = draft_need(text, _catalog(conn, actor.community_id), clock.now(), _completer())
    return {
        "draft": {
            "title": draft.title,
            "required_tags": list(draft.required_tags),
            "allowed_modes": [mode.value for mode in draft.allowed_modes],
            "service_place_id": draft.service_place_id,
            "handover_place_id": draft.handover_place_id,
            "earliest_at": serialize.iso(draft.earliest_at),
            "deadline_at": serialize.iso(draft.deadline_at),
            "service_minutes": draft.service_minutes,
            "max_cost_grosz": draft.max_cost_grosz,
        },
        "filled_by": draft.filled_by,
        "source": draft.source,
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
