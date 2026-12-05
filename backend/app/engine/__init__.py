"""Silnik STYK (Fusion Engine): czyste funkcje, bez bazy, HTTP i LLM (docs/FUSION_Concept.md §4–§7, §12).

Wejście: niezmienny stan (dataclasses) zbudowany przez warstwę db + aktualny czas z ``clock.now()``.
Wyjście: propozycje (paczka + alternatywy), delta, harmonogram, wyjaśnienia i kody przyczyn odrzucenia.
Dzięki temu silnik testujemy w izolacji na fixtures scenariuszy demo A (Along) i B (Together).

Planowane moduły (każdy w osobnym pliku, osobny task):
- ``model.py``        — typy domenowe: Place, Edge, Plan, PlanStop, Capability, Need, Assignment, Reservation
- ``graph.py``        — schematyczny graf kampusu, najkrótsze czasy (Dijkstra); bez linii prostych jako tras
- ``constraints.py``  — twarde ograniczenia §4.4 z kodami przyczyn
                         (MODE_MISMATCH, TAG_MISMATCH, PLACE_NOT_ALLOWED, TIME_WINDOW, OVER_BUDGET,
                          OVER_COST, CAPACITY, PLAN_EXPIRED, NEED_RESERVED, BLOCKED, ...)
- ``along.py``        — Fusion Along: wstawianie przystanków/przekazań, delta = trasa z fuzją − trasa bazowa
                         + obsługa; wspólny punkt liczony raz
- ``together.py``     — Fusion Together: sekwencyjne okna po bazowej czynności, delta = suma minut obsługi
- ``cluster.py``      — pula ≤ 8 kandydatów, podzbiory ≤ 256, ranking
                         (-liczba potrzeb, delta, najbliższy deadline, stabilne ID) + alternatywy indywidualne
- ``ttl.py``          — accept_until = min(created_at + ttl, departure_at); TTL dotyczy dołączania
- ``role_switch.py``  — kolejna fuzja tylko przy obustronnym opt-in, preferencja odwrócenia ról

Akceptacja i atomowa rezerwacja (§7 on_accept) należą do warstwy db/api, w transakcji;
silnik dostarcza tylko funkcję ponownej walidacji harmonogramu względem bieżących rezerwacji.

Twarda zasada (pilnuje jej tests/test_architecture.py): pliki w tym pakiecie nie importują
fastapi, sqlite3, app.db, app.api, httpx ani anthropic.
"""
