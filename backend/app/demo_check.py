"""Kontrola przed pitchem: reset demo i sprawdzenie ścieżek pokazywanych na scenie.

Uruchomienie (macOS i Windows, bez dodatkowych zależności), przy działającym backendzie:

    python -m app.demo_check                       # http://localhost:8000
    python -m app.demo_check --url http://192.168.0.10:8000

UWAGA: wywołuje ``POST /api/demo/reset``, więc kasuje bieżące dane demo. Oczekiwane wyniki
silnika czyta z ``contract/fixtures``; nic tu nie jest liczone ani udawane, skrypt tylko porównuje
odpowiedzi prawdziwego API. Kod wyjścia 0 = wszystko OK, 1 = coś padło (lista poniżej).
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
from collections.abc import Callable
from pathlib import Path

CONTRACT = Path(__file__).resolve().parents[2] / "contract" / "fixtures"
USERS = ("u_tomek", "u_julia", "u_adam", "u_michal", "u_kasia", "u_ola")

# (metoda, ścieżka, body albo None, użytkownik albo None) -> (status HTTP, JSON albo None)
Call = Callable[[str, str, dict | None, str | None], tuple[int, dict | None]]

MATCHES = (
    ("/api/plans/along_01/matches", "u_tomek", "matches-along_01-budget8.json", "Scenariusz A, limit 8 min"),
    ("/api/plans/along_01/matches?extra_budget_minutes=4", "u_tomek", "matches-along_01-budget4.json",
     "Scenariusz A, limit 4 min"),
    ("/api/plans/together_01/matches", "u_ola", "matches-together_01-limit15.json",
     "Scenariusz B, limit 15 min"),
    ("/api/plans/together_01/matches?extra_budget_minutes=10", "u_ola", "matches-together_01-limit10.json",
     "Scenariusz B, limit 10 min"),
)  # fmt: skip


def _expected(fixture: str) -> tuple[list[str], int] | None:
    best = json.loads((CONTRACT / fixture).read_text(encoding="utf-8"))["best"]
    return (sorted(best["need_ids"]), best["delta_minutes"]) if best else None


def run_checks(call: Call) -> list[tuple[bool, str]]:
    """Lista (ok, opis). Każdy krok niezależny: jeden błąd nie zatrzymuje reszty."""
    results: list[tuple[bool, str]] = []

    def check(ok: bool, label: str, detail: str = "") -> None:
        results.append((ok, label if ok or not detail else f"{label}: {detail}"))

    status, body = call("POST", "/api/demo/reset", None, None)
    check(status == 200 and bool(body and body.get("ok")), "Reset demo", f"HTTP {status}")

    for path, user, fixture, label in MATCHES:
        status, body = call("GET", path, None, user)
        best = (body or {}).get("best")
        got = (sorted(best["need_ids"]), best["delta_minutes"]) if best else None
        want = _expected(fixture)
        check(status == 200 and got == want, label, f"HTTP {status}, jest {got}, oczekiwano {want}")

    status, body = call("POST", "/api/ai/need-draft", {"text": "wydruk z ksera na jutro rano"}, "u_julia")
    variants = (body or {}).get("variants", [])
    source = variants[0]["source"] if variants else "-"
    check(status == 200 and len(variants) >= 1, f"Asystent A/B/C ({len(variants)} prop., źródło: {source})",
          f"HTTP {status}")  # fmt: skip

    for user in USERS:
        status, body = call("GET", "/api/ai/habits", None, user)
        found = (body or {}).get("habits", [])
        check(status == 200 and bool(found), f"„Znowu to samo?” dla {user} ({len(found)})", f"HTTP {status}")
        status, _ = call("GET", "/api/me/home", None, user)
        check(status == 200, f"Start „Dziś” dla {user}", f"HTTP {status}")

    status, body = call("GET", "/api/ai/interest-fusions", None, "u_kasia")
    titles = [item["title"] for item in (body or {}).get("interest_fusions", [])]
    check(
        status == 200 and bool(titles),
        f"Fuzja zainteresowań u Kasi ({', '.join(titles) or '-'})",
        f"HTTP {status}",
    )

    status, body = call("GET", "/", None, None)
    check(status == 200, "Frontend pod / (npm run build)", f"HTTP {status}, zbuduj frontend/dist")
    return results


def http_call(base_url: str) -> Call:
    def call(method: str, path: str, body: dict | None, user: str | None) -> tuple[int, dict | None]:
        data = json.dumps(body).encode() if body is not None else None
        request = urllib.request.Request(base_url.rstrip("/") + path, data=data, method=method)
        request.add_header("Content-Type", "application/json")
        if user:
            request.add_header("X-Demo-User", user)
        try:
            with urllib.request.urlopen(request, timeout=20) as response:
                status, raw = response.status, response.read()
        except urllib.error.HTTPError as error:
            status, raw = error.code, error.read()
        except OSError as error:
            return 0, {"error": str(error)}
        try:
            return status, json.loads(raw)
        except ValueError:
            return status, None

    return call


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Kontrola demo STYK przed pitchem (resetuje dane demo).")
    parser.add_argument("--url", default="http://localhost:8000", help="adres backendu")
    args = parser.parse_args(argv)
    results = run_checks(http_call(args.url))
    for ok, label in results:
        print(f"{'OK  ' if ok else 'BŁĄD'}  {label}")
    failed = sum(not ok for ok, _ in results)
    print(f"\n{len(results) - failed}/{len(results)} OK" + ("" if not failed else f", {failed} do naprawy"))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
