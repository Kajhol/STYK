"""Strażnik architektury: silnik to czyste funkcje (FUSION_Concept §12).

Jeśli ten test pada, ktoś (albo agent AI) wciągnął bazę, HTTP lub LLM do app/engine.
Przenieś ten kod do app/db, app/api albo app/ai, a do silnika przekazuj gotowe dane.
"""

import ast
from pathlib import Path

ENGINE_DIR = Path(__file__).resolve().parents[1] / "app" / "engine"
FORBIDDEN = ("fastapi", "sqlite3", "httpx", "anthropic", "app.db", "app.api", "app.ai", "app.main")


def _imported_modules(source: str) -> set[str]:
    modules: set[str] = set()
    for node in ast.walk(ast.parse(source)):
        if isinstance(node, ast.Import):
            modules.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            modules.add(node.module)
            modules.update(f"{node.module}.{alias.name}" for alias in node.names)
    return modules


def test_engine_has_no_io_dependencies():
    offenders = []
    for path in ENGINE_DIR.rglob("*.py"):
        for module in _imported_modules(path.read_text(encoding="utf-8")):
            if any(module == bad or module.startswith(f"{bad}.") for bad in FORBIDDEN):
                offenders.append(f"{path.name}: {module}")
    assert not offenders, "Silnik musi być czysty, usuń importy: " + ", ".join(offenders)
