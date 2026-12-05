"""Obiekty silnika -> JSON wg contract/api.md (snake_case, daty z offsetem Europe/Warsaw)."""

from __future__ import annotations

from datetime import datetime

from app import clock
from app.engine.cluster import MatchResult
from app.engine.model import Need, NeedStatus, Option, Place, Plan, PlanStatus, User, World


def iso(value: datetime) -> str:
    return clock.to_local(value).isoformat()


def person(user_id: str, world: World) -> dict:
    user: User | None = world.users.get(user_id)
    return {"id": user_id, "display_name": user.display_name if user else user_id}


def plan_status(plan: Plan, now: datetime) -> str:
    """Status widoczny dla użytkownika: po ``accept_until`` plan jest zamknięty na dołączanie (§4.5)."""
    if plan.status is PlanStatus.OPEN and now >= plan.accept_until:
        return PlanStatus.CLOSED_TO_JOIN.value
    return plan.status.value


def need_status(need: Need, now: datetime) -> str:
    if need.status is NeedStatus.OPEN and now > need.deadline_at:
        return NeedStatus.EXPIRED.value
    return need.status.value


def plan_json(plan: Plan, world: World, now: datetime) -> dict:
    return {
        "id": plan.id,
        "host": person(plan.host_id, world),
        "community_id": plan.community_id,
        "mode": plan.mode.value,
        "action_tag": plan.action_tag,
        "title": plan.title,
        "created_at": iso(plan.created_at),
        "start_at": iso(plan.start_at),
        "base_end_at": iso(plan.base_end_at),
        "accept_until": iso(plan.accept_until),
        "extra_budget_minutes": plan.extra_budget_minutes,
        "max_requests": plan.max_requests,
        "max_cost_grosz": plan.max_cost_grosz,
        "place_ids": list(plan.place_ids),
        "allowed_detour_place_ids": sorted(plan.allowed_detour_place_ids),
        "capabilities": [
            {
                "tag": c.tag,
                "type": c.type.value,
                "label": c.label,
                "quantity": c.quantity,
                "conditions": c.conditions,
            }
            for c in plan.capabilities
        ],
        "conditions": list(plan.conditions),
        "status": plan_status(plan, now),
        "version": plan.version,
    }


def need_json(need: Need, world: World, now: datetime) -> dict:
    return {
        "id": need.id,
        "requester": person(need.requester_id, world),
        "community_id": need.community_id,
        "title": need.title,
        "required_tags": sorted(need.required_tags),
        "allowed_modes": sorted(mode.value for mode in need.allowed_modes),
        "service_place_id": need.service_place_id,
        "handover_place_id": need.handover_place_id,
        "earliest_at": iso(need.earliest_at),
        "deadline_at": iso(need.deadline_at),
        "service_minutes": need.service_minutes,
        "quantity": need.quantity,
        "estimated_cost_grosz": need.estimated_cost_grosz,
        "max_cost_grosz": need.max_cost_grosz,
        "status": need_status(need, now),
        "version": need.version,
    }


def option_json(option: Option, needs_by_id: dict[str, Need], world: World, now: datetime) -> dict:
    return {
        "need_ids": list(option.need_ids),
        "needs": [need_json(needs_by_id[need_id], world, now) for need_id in option.need_ids],
        "baseline_minutes": option.baseline_minutes,
        "proposed_minutes": option.proposed_minutes,
        "delta_minutes": option.delta_minutes,
        "estimated": option.estimated,
        "start_at": iso(option.start_at),
        "end_at": iso(option.end_at),
        "steps": [
            {
                "kind": step.kind.value,
                "place_id": step.place_id,
                "start_at": iso(step.start_at),
                "end_at": iso(step.end_at),
                "label": step.label,
                "need_ids": list(step.need_ids),
            }
            for step in option.steps
        ],
        "explanation": option.explanation,
    }


def matches_json(
    plan: Plan,
    result: MatchResult,
    best: Option | None,
    needs_by_id: dict[str, Need],
    world: World,
    now: datetime,
    *,
    preview: bool,
) -> dict:
    return {
        "plan_id": plan.id,
        "mode": plan.mode.value,
        "extra_budget_minutes": result.extra_budget_minutes,
        "preview": preview,
        "accept_until": iso(plan.accept_until),
        "best": option_json(best, needs_by_id, world, now) if best else None,
        "alternatives": [option_json(o, needs_by_id, world, now) for o in result.alternatives],
        "rejected": [
            {
                "need": need_json(r.need, world, now),
                "code": r.violation.code.value,
                "reason": r.violation.reason,
            }
            for r in result.rejected
        ],
        "searched": {"candidates": result.searched.candidates, "subsets": result.searched.subsets},
    }


def _number(value: float | None) -> float | int | None:
    return int(value) if value is not None and float(value).is_integer() else value


def place_json(place: Place) -> dict:
    return {
        "id": place.id,
        "label": place.label,
        "public_zone": place.public_zone,
        "x": _number(place.x),
        "y": _number(place.y),
    }


PENDING = ("PROPOSED", "PARTIALLY_ACCEPTED")


def assignment_status(row, plan: Plan, now: datetime) -> str:
    """Niepotwierdzona propozycja po TTL planu już nie obowiązuje (T07), nawet zanim ktoś ją ruszy."""
    if row["status"] in PENDING and (plan.status is not PlanStatus.OPEN or now >= plan.accept_until):
        return "EXPIRED"
    return row["status"]


def _optional_iso(value: str | None) -> str | None:
    return iso(clock.parse_iso(value)) if value else None


def assignment_json(row, plan: Plan, need: Need, world: World, now: datetime) -> dict:
    return {
        "id": row["id"],
        "fusion_id": row["fusion_id"],
        "plan": plan_json(plan, world, now),
        "need": need_json(need, world, now),
        "need_version": row["need_version"],
        "proposed_start_at": iso(clock.parse_iso(row["proposed_start_at"])),
        "proposed_end_at": iso(clock.parse_iso(row["proposed_end_at"])),
        "extra_minutes": row["extra_minutes"],
        "estimated_cost_grosz": row["estimated_cost_grosz"],
        "host_confirmed_at": _optional_iso(row["host_confirmed_at"]),
        "requester_confirmed_at": _optional_iso(row["requester_confirmed_at"]),
        "version": row["version"],
        "status": assignment_status(row, plan, now),
        "host_decision": row["host_decision"],
        "requester_decision": row["requester_decision"],
    }


def reservation_json(row) -> dict:
    return {
        "id": row["id"],
        "plan_id": row["plan_id"],
        "need_id": row["need_id"],
        "assignment_id": row["assignment_id"],
        "start_at": iso(clock.parse_iso(row["start_at"])),
        "end_at": iso(clock.parse_iso(row["end_at"])),
        "extra_minutes": row["extra_minutes"],
        "cost_grosz": row["cost_grosz"],
        "status": "CONFIRMED" if row["status"] == "ACTIVE" else row["status"],
    }


def fusion_json(row) -> dict:
    return {
        "id": row["id"],
        "plan_id": row["plan_id"],
        "plan_version": row["plan_version"],
        "delta_minutes": row["delta_minutes"],
        "status": row["status"],
        "created_at": iso(clock.parse_iso(row["created_at"])),
    }
