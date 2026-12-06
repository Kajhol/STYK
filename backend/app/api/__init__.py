"""Trasy HTTP pod prefiksem /api.

Każda grupa endpointów to osobny plik (np. plans.py, needs.py, assignments.py, follow_ups.py)
z własnym ``router``, dopinanym tutaj. Dzięki temu nowe endpointy nie wymagają edycji main.py
i nie powodują konfliktów.
Kształt odpowiedzi musi zgadzać się z contract/ (task 1.4).
Aktywny użytkownik (konto demo) zawsze z sesji, nigdy z body.
"""

from fastapi import APIRouter

from app.api import (
    ai,
    assignments,
    auth,
    demo,
    followups,
    fusions,
    me,
    meta,
    needs,
    places,
    plans,
    projects,
    windows,
)

api_router = APIRouter(prefix="/api")
api_router.include_router(meta.router)
api_router.include_router(demo.router)
api_router.include_router(places.router)
api_router.include_router(plans.router)
api_router.include_router(needs.router)
api_router.include_router(fusions.router)
api_router.include_router(assignments.router)
api_router.include_router(auth.router)
api_router.include_router(ai.router)
api_router.include_router(me.router)
api_router.include_router(followups.router)
api_router.include_router(projects.router)
api_router.include_router(windows.router)
