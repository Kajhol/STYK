"""Role Switch / kolejna fuzja (FUSION_Concept §5, T12): czyste funkcje, bez bazy i HTTP.

Wejście to para osób po obustronnie potwierdzonym wykonaniu i obustronnej zgodzie (sprawdza to API).
Silnik szuka między nimi kolejnej zgodnej okazji na aktualnych planach i potrzebach:

- te same ograniczenia co Fusion Engine (``find_matches``: tryb, tagi, czas, budżet, TTL, blokady,
  rezerwacje), bez żadnego obejścia;
- preferuje odwrócenie ról (dotychczas potrzebujący jest teraz gospodarzem), ale nie wymusza symetrii:
  zwykła kolejna fuzja tej samej pary też jest okazją;
- brak zgodnej okazji = brak sugestii (pusta lista), nigdy „prawie pasuje”.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime

from app.engine.cluster import builder_for, find_matches
from app.engine.graph import CampusGraph
from app.engine.model import Need, Option, Plan, World


@dataclass(frozen=True, slots=True)
class FollowUp:
    plan: Plan
    need: Need
    option: Option
    roles_swapped: bool


def follow_ups(
    previous_host_id: str,
    previous_requester_id: str,
    plans: Sequence[Plan],
    needs: Sequence[Need],
    world: World,
    now: datetime,
    graph: CampusGraph,
) -> list[FollowUp]:
    """Wykonalne kolejne fuzje tej pary: najpierw z odwróconymi rolami, potem najniższa delta."""
    pair = {previous_host_id, previous_requester_id}
    found: list[FollowUp] = []
    for plan in sorted(plans, key=lambda p: p.id):
        if plan.host_id not in pair:
            continue
        other = (pair - {plan.host_id}).pop()
        own = [n for n in needs if n.requester_id == other]
        if not own:
            continue
        result = find_matches(plan, own, world, now, builder_for(plan, graph))
        # Pojedyncze opcje: sugestia dotyczy jednej konkretnej potrzeby drugiej osoby.
        for option in result.alternatives:
            need = next(n for n in own if n.id == option.need_ids[0])
            found.append(FollowUp(plan, need, option, roles_swapped=plan.host_id == previous_requester_id))
    found.sort(
        key=lambda f: (not f.roles_swapped, f.option.delta_minutes, f.option.start_at, f.plan.id, f.need.id)
    )
    return found
