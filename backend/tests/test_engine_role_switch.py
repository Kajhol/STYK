"""Role Switch w silniku (app/engine/role_switch.py, §5, T12): te same ograniczenia co Fusion Engine."""

from dataclasses import replace

from app.engine.graph import CampusGraph
from app.engine.model import Block
from app.engine.role_switch import follow_ups
from tests.engine_fixtures import EDGES, NOW_B, PANTS, PLAN_TOGETHER, POCKET, world

GRAPH = CampusGraph(EDGES)
# Po szyciu Oli (gospodarz) z Julią (potrzeba): Julia ma teraz własny plan, a Ola potrzebę.
JULIA_PLAN = replace(PLAN_TOGETHER, id="julia_plan", host_id="u_julia")
OLA_NEED = replace(PANTS, id="ola_need", requester_id="u_ola")


def run(plans, needs, **world_changes):
    return follow_ups("u_ola", "u_julia", plans, needs, world(**world_changes), NOW_B, GRAPH)


def test_swapped_roles_give_a_real_engine_option():
    [found] = run([JULIA_PLAN], [OLA_NEED])
    assert found.roles_swapped and (found.plan.id, found.need.id) == ("julia_plan", "ola_need")
    assert found.option.need_ids == ("ola_need",) and found.option.delta_minutes == 10


def test_swapped_roles_come_before_the_same_roles_again():
    ola_again = replace(PLAN_TOGETHER, id="ola_again")
    julia_need = replace(POCKET, id="julia_need", requester_id="u_julia")
    found = run([ola_again, JULIA_PLAN], [julia_need, OLA_NEED])
    assert [(f.plan.id, f.roles_swapped) for f in found] == [("julia_plan", True), ("ola_again", False)]


def test_only_this_pair_counts():
    adam_plan = replace(PLAN_TOGETHER, id="adam_plan", host_id="u_adam")
    # Plan Adama i potrzeba Adama to nie jest kolejna fuzja Oli i Julii.
    assert run([adam_plan], [OLA_NEED]) == []
    assert run([JULIA_PLAN], [replace(POCKET, id="adam_need")]) == []


def test_same_constraints_as_fusion_engine_no_bypass():
    # Za mały budżet planu Julii: brak dopasowania = brak sugestii, nigdy „prawie pasuje”.
    assert run([replace(JULIA_PLAN, extra_budget_minutes=5)], [OLA_NEED]) == []
    # TTL dołączania minął.
    assert run([replace(JULIA_PLAN, accept_until=NOW_B)], [OLA_NEED]) == []
    # Brak umiejętności, której potrzebuje Ola.
    assert run([replace(JULIA_PLAN, capabilities=())], [OLA_NEED]) == []
    # Blokada między tymi osobami wyklucza kolejną fuzję, nawet przy wcześniejszej zgodzie.
    assert run([JULIA_PLAN], [OLA_NEED], blocks=(Block("u_ola", "u_julia"),)) == []
