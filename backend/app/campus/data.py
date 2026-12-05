"""Gotowa mapa kampusu (``campus_map.json``), wygenerowana offline przez ``scripts/campus_map.py``.

Seed bierze z niej punkty i minuty przejść, a ``GET /api/map`` oddaje geometrię frontendowi.
Plik jest wynikiem skryptu: nie edytuj go ręcznie, tylko uruchom skrypt ponownie.
"""

from __future__ import annotations

import json
from pathlib import Path

MAP_PATH = Path(__file__).with_name("campus_map.json")

CAMPUS_MAP: dict = json.loads(MAP_PATH.read_text(encoding="utf-8"))
