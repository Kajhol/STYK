"""Asystent AI STYK: podpowiedzi z tekstu, zawsze do potwierdzenia przez użytkownika (FUSION_Concept §12).

Zasada „AI proponuje, silnik weryfikuje”:
- LLM (opcjonalny) zamienia luźny opis na szkic potrzeby albo podpowiada zasoby planu,
- wynik LLM jest walidowany względem zamkniętego katalogu (tagi, miejsca, zdolności z bazy);
  nieznane wartości są odrzucane, a nie zgadywane,
- bez klucza ``ANTHROPIC_API_KEY`` działają reguły ze słów kluczowych (T13: demo bez LLM),
- nic nie trafia do bazy bez decyzji użytkownika; dopasowania, trasy i delty liczy wyłącznie silnik.

Moduły:
- ``catalog.py`` — zamknięty katalog (tagi, tryby, miejsca, zdolności) zbudowany z danych bazy
- ``text.py``    — normalizacja polskiego tekstu (bez ogonków) do reguł
- ``rules.py``   — deterministyczny fallback: słowa kluczowe, godziny, minuty, kwoty
- ``llm.py``     — jedyne miejsce, które woła LLM; każdy błąd = brak podpowiedzi (``None``)
- ``draft.py``   — AI-1: tekst → szkic potrzeby (reguły + LLM, walidacja, scalenie)
- ``offers.py``  — AI-2: ukryte zasoby, czyli co jeszcze gospodarz może zaoferować w planie

Pakiet nie importuje ``app.db`` ani ``app.api``: katalog i czas dostaje z warstwy API.
Silnik (``app.engine``) nie może importować tego pakietu (pilnuje tego tests/test_architecture.py).
"""
