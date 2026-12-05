"""Publiczne punkty kampusu, krawędzie schematu i gotowe czynności (GET /api/places, GET /api/presets)."""

from fastapi import APIRouter

from app.api import serialize
from app.api.deps import Conn
from app.db import store

router = APIRouter(tags=["places"])

SCHEMATIC_NOTE = "Fikcyjny schemat kampusu; czasy szacunkowe, nie pomiar."


@router.get("/places")
def places(conn: Conn) -> dict:
    return {
        "places": [serialize.place_json(place) for place in store.list_places(conn)],
        "edges": [
            {
                "from_place_id": e.from_place_id,
                "to_place_id": e.to_place_id,
                "travel_minutes": e.travel_minutes,
            }
            for e in store.list_edges(conn)
            if e.active
        ],
        "schematic": True,
        "note": SCHEMATIC_NOTE,
    }


@router.get("/presets")
def presets(conn: Conn) -> dict:
    return {"presets": store.list_presets(conn)}
