"""Silnik STYK: czyste funkcje, bez bazy, HTTP i LLM (STYK_FINAL §8, §11).

Wejście: niezmienny stan (dataclasses) zbudowany przez warstwę db. Wyjście: wyniki + kody przyczyn.
Dzięki temu silnik testujemy w izolacji, a symulator może uruchomić go na kopii stanu
bez ryzyka zapisu (STYK_FINAL §5.5).

Planowane moduły (każdy w osobnym pliku, osobny task):
- ``model.py``        — typy domenowe: User, Preference, Window, Need, Resource, Template, Opportunity
- ``tags.py``         — słownik tagów, synonimy, normalizacja
- ``templates.py``    — szablony scenariuszy T01–T05 (role, warianty form kontaktu)
- ``candidates.py``   — generateCandidates: przypisanie potrzeb i zasobów do ról (Fusion)
- ``constraints.py``  — evaluateConstraints: twarde ograniczenia, kody przyczyn
                         (RESOURCE_UNCONFIRMED, TIME_BUDGET, NO_OVERLAP, MODE_NOT_ALLOWED, BLOCKED, ...)
- ``rank.py``         — score = .30N + .25R + .20E + .15T + .10C + wyjaśnienia
- ``build.py``        — buildOpportunities: kandydaci → ograniczenia → ranking → grupowanie po kluczu
- ``simulate.py``     — Potential Simulator: różnica zbiorów kluczy, Missing Piece
- ``baseline.py``     — prosty matcher jawnych ofert (do porównania „zwykły matcher vs STYK”)

Twarda zasada (pilnuje jej tests/test_architecture.py): pliki w tym pakiecie nie importują
fastapi, sqlite3, app.db, app.api, httpx ani anthropic.
"""
