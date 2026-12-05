"""Trasy HTTP pod prefiksem /api.

Każda grupa endpointów to osobny plik (np. plans.py, needs.py, assignments.py, follow_ups.py)
z własnym ``router``, dopinanym tutaj. Dzięki temu nowe endpointy nie wymagają edycji main.py
i nie powodują konfliktów.
Kształt odpowiedzi musi zgadzać się z contract/ (task 1.4).
Aktywny użytkownik (konto demo) zawsze z sesji, nigdy z body.
"""

from fastapi import APIRouter

from app.api import meta

api_router = APIRouter(prefix="/api")
api_router.include_router(meta.router)
