"""Punkty kampusu, mapa budynków i gotowe czynności (GET /api/places, GET /api/map, GET /api/presets)."""

from fastapi import APIRouter

from app.api import serialize
from app.api.deps import Conn
from app.campus.data import CAMPUS_MAP
from app.db import store

router = APIRouter(tags=["places"])

SCHEMATIC_NOTE = (
    "Punkty publiczne kampusu w siatce 0–100, z mapy budynków (skala z OpenStreetMap). "
    "Czasy szacunkowe: trasa wokół budynków, 80 m na minutę."
)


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


@router.get("/map")
def campus_map() -> dict:
    """Geometria do narysowania mapy: budynki (przeszkody), wejścia, punkty i trasy A* w metrach.

    Minuty tras są tymi samymi liczbami, które silnik dostaje jako krawędzie grafu (seed).
    """
    return CAMPUS_MAP
