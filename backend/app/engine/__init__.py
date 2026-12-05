"""Silnik STYK (Fusion Engine): czyste funkcje, bez bazy, HTTP i LLM (docs/FUSION_Concept.md §4–§7, §12).

Wejście: niezmienny stan (dataclasses) zbudowany przez warstwę db + aktualny czas z ``clock.now()``.
Wyjście: propozycje (paczka + alternatywy), delta, harmonogram, wyjaśnienia i kody przyczyn odrzucenia.
Dzięki temu silnik testujemy w izolacji na fixtures scenariuszy demo A (Along) i B (Together).

Moduły:
- ``model.py``        — typy domenowe (Plan, Need, Capability, Reservation, World, Option, Step)
- ``graph.py``        — schematyczny graf kampusu, najkrótsze czasy (Dijkstra); bez linii prostych jako tras
- ``constraints.py``  — twarde ograniczenia §4.4 z kodami przyczyn (MODE_MISMATCH, TAG_MISMATCH, ...)
- ``along.py``        — Fusion Along: wstawianie przystanków/przekazań, delta = trasa z fuzją − trasa bazowa
- ``together.py``     — Fusion Together: sekwencyjne okna po bazowej czynności, delta = o ile gospodarz
                         zostaje dłużej (z czekaniem na kolejną osobę)
- ``cluster.py``      — pula ≤ 8 kandydatów, podzbiory ≤ 255, ranking
                         (-liczba potrzeb, delta, najbliższy deadline, stabilne ID) + alternatywy indywidualne
- później: ponowna walidacja przy akceptacji (2.5) i Role Switch (2.7)

Dane z bazy ładuje ``app/db/store.py``, a wynik na JSON zamienia ``app/api/serialize.py``.

Akceptacja i atomowa rezerwacja (§7 on_accept) należą do warstwy db/api, w transakcji;
silnik dostarcza tylko funkcję ponownej walidacji harmonogramu względem bieżących rezerwacji.

Twarda zasada (pilnuje jej tests/test_architecture.py): pliki w tym pakiecie nie importują
fastapi, sqlite3, app.db, app.api, httpx ani anthropic.
"""
