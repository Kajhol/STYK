# STYK — instrukcje dla agentów AI (Claude Code, Codex, Cursor itd.)

Koncept i specyfikacja: [docs/FUSION_Concept.md](docs/FUSION_Concept.md) (wersja 1.1, 5.12.2026).
**Zastępuje wcześniejszy koncept** (`STYK_FINAL`: Human Potential Engine, Potential Simulator, Missing Piece, Social Crafting).
Przeczytaj odpowiednią sekcję, zanim zaczniesz. W razie sprzeczności wygrywa `docs/FUSION_Concept.md`.

**Produkt nazywa się STYK.** Dokument używa roboczej nazwy „FUSION”; w UI, pitchu i kodzie piszemy „STYK”.
„Fusion Engine”, „Fusion Along”, „Fusion Together” i „Role Switch” to nazwy funkcji STYK.

## Produkt w 30 sekund

> To, co dla Ciebie jest codziennością, dla kogoś innego może być rozwiązaniem problemu.

- Jednostka produktu: **plan**, czyli coś, co ktoś i tak robi (okno współdzielenia), z miejscem, czasem, zasobem, budżetem dodatkowych minut i trybem pomocy.
- **Feature 1 (P0): Fusion Engine**, jeden mechanizm w dwóch trybach:
  - **Along** („pomogę Ci po drodze”): trasa po kampusie + drobne potrzeby po drodze, grupowanie kilku potrzeb w jedną trasę.
  - **Together** („użyjmy tego razem”): stacjonarna czynność + sprzęt i/lub umiejętność, sekwencyjne okna po bazowej czynności.
- **Feature 2 (P0): Role Switch**: po wykonaniu fuzji i **obustronnym** prywatnym opt-in silnik szuka kolejnej zgodnej okazji, preferując odwrócenie ról.
- Clustering, TTL, budżet delta i mapa wspierają Fusion Engine; to nie są osobne produkty.
- **Projekty (P1, §3.4)**: osobna zakładka do szukania ludzi do projektów technicznych (CAD i druk 3D, programowanie, elektronika). Autor decyduje o zgłoszeniach, odmowa bez konsekwencji. Nie wpływa na silnik.

## Zasady produktu (nie łam ich w kodzie ani w UI)

1. **Nie budujemy** marketplace'u, aplikacji randkowej, kuriera na żądanie ani banku czasu. Nie wymuszamy spotkań, wymiany jeden za jeden ani spłacania przysług. Brak rankingów popularności i długu. Zakładka Projekty (§3.4) to świadomy wyjątek: proste zgłoszenia z decyzją autora, bez zadań, ról i czatu (to P2).
2. **Wszystko z danych i kodu:** dopasowania, trasy, koszty, statusy, limity i liczniki liczy silnik. **Zakaz hardkodowania wyników pod demo.** Seed jest jawnie oznaczony jako fikcyjny.
3. **Nie udajemy** integracji z bankiem, geolokalizacji na żywo, wysłanych powiadomień ani weryfikacji uczelni. Demo działa bez klucza LLM, map API i płatności (T13).
4. **Logika wykonalności jest deterministyczna.** LLM (opcjonalny) tylko podpowiada tagi/kategorie z tekstu i czytelny opis; użytkownik je potwierdza, jest fallback ręczny. AI nie wymyśla tras, liczb ani nie rozstrzyga o bezpieczeństwie.
5. **Zgoda zawsze obustronna** na aktualną wersję propozycji. Jednostronna chęć ponownego kontaktu nie jest ujawniana. Odmowa bez konsekwencji.
6. **Prywatność:** tylko publiczne punkty kampusu, bez lokalizacji pokoju/akademika, bez śledzenia na żywo. Nie przyjmujemy kodów odbioru, danych płatniczych, dokumentów poufnych ani haseł.
7. **Uczciwe komunikaty:** szacowane minuty oznaczamy jako szacunek; nie twierdzimy, że oszczędzono CO2/pieniądze/czas, że powstała przyjaźń ani że produkt jest „pierwszy na świecie”. Bez etykiet typu „samotny”, „dłużnik”, „wartość społeczna”.
8. **Priorytety:** P0 > P1 > P2. Nie implementuj P2 kosztem P0. Jeśli brakuje czasu, usuń P1/P2 zamiast udawać działanie P0 (§12).

## Właściciele folderów

| Folder | Właściciel | Zasada |
|---|---|---|
| `backend/` | **B** (silnik i backend) | Zmienia tylko B |
| `frontend/` | **C** (aplikacja i UX) | Zmienia tylko C |
| `contract/` | B + C | Kontrakt API i fixtures JSON. Zmiany **tylko osobnym PR-em**, zatwierdzanym przez drugą osobę |
| `docs/` | **A** (pitch i research) | README uzupełnia A na końcu |
| `.github/`, pliki w katalogu głównym | B | Zmiany po uzgodnieniu z zespołem |

## Zasady pracy

1. **Zmieniaj tylko pliki z bieżącego taska** i tylko w folderze właściciela, dla którego pracujesz. Nie poprawiaj „przy okazji” cudzego kodu. Jeśli coś trzeba zmienić poza zakresem, opisz to w raporcie.
2. **Nie zmieniaj `contract/` w tym samym PR co kod.** Zmiana kontraktu to osobny PR.
3. **Zakaz hardkodowania wyników** (delta, liczby dopasowań, statusy, odpowiedzi API pod demo). Wyniki liczy prawdziwy silnik na danych z bazy.
4. **Żadnych sekretów w repo.** Konfiguracja przez zmienne środowiskowe, wzór w `.env.example`.
5. Minimalne zależności. Nową zależność dopisz do `backend/requirements.txt` albo `frontend/package.json` i wspomnij w opisie PR.
6. Frontend: kolory, odstępy, promienie i ruch **tylko z tokenów** w `frontend/src/styles/tokens.css`. Jeden styl przycisku i karty. Nie dodawaj drugiej biblioteki UI ani CSS-frameworka bez zgody C. Bez fioletu.
7. Zespół pracuje na macOS i Windows: komendy i skrypty muszą działać na obu (skrypty npm/Python zamiast bash, ścieżki przez `pathlib`/`path`).
8. Nie twierdź, że coś działa, dopóki tego nie uruchomisz i nie przetestujesz.

## Stack

- Backend: Python 3.11+, FastAPI, SQLite, pytest. Kod w `backend/app/`, testy w `backend/tests/`.
- Frontend: Vite + React + TypeScript w `frontend/`, testy Vitest + Testing Library. Wywołania API tylko przez `frontend/src/api/`. Dev na :5173 z proxy do backendu; `npm run build` tworzy `frontend/dist`, który backend serwuje pod `/`.
- Silnik (Fusion Engine + Role Switch) to czyste funkcje w `backend/app/engine/`, testowane niezależnie od API.

## Silnik: reguły, które musi spełniać (§4–§7)

- **Twarde ograniczenia (§4.4):** ta sama społeczność, różne osoby, aktywne rekordy, zgodny tryb i tagi, brak blokady; miejsce/trasa, sprzęt/umiejętności, ilość/capacity, materiały; termin w oknie potrzeby, dostępności i planu, bez kolizji z potwierdzonymi rezerwacjami; łączna delta ≤ budżet gospodarza; koszt zakupów ≤ limit gospodarza i ≤ limit potrzebującego; plan nie wygasł, potrzeba niezarezerwowana; wszystko jawnie dopuszczone.
- **Delta (§4.2):** Along = czas trasy z przystankami − trasa bazowa + obsługa/przekazania; wspólny punkt liczony raz, obsługa każdej potrzeby osobno; delta ≥ 0. Together = suma minut dodatkowego użycia/obsługi, kolejne osoby **sekwencyjnie** po bazowej czynności; cały udział musi zmieścić się w dostępności obu stron. Brak materiałów → brak dopasowania lub „wymaga uzgodnienia”.
- **Clustering (§4.3):** pula do 8 kandydatów (deterministycznie), podzbiory do 256. Ranking: więcej różnych potrzeb → niższa delta → najbliższy deadline → stabilne ID. Pokazuj najlepszą paczkę **i** zgodne opcje indywidualne. Nie deklaruj globalnego optimum poza przeszukaną pulą.
- **Trasy:** schematyczny graf punktów kampusu (fikcyjny, opisany), czasy np. Dijkstrą + czasy obsługi. Nie przedstawiaj linii prostej jako trasy.
- **TTL (§4.5):** `accept_until = min(created_at + ttl_minutes, departure_at)`, domyślnie 15 min. TTL dotyczy dołączania, nie wykonania. Akceptację sprawdza **serwer** na aktualnym czasie (`clock.now()`); licznik w UI to tylko wizualizacja.
- **Akceptacja i rezerwacja (§7):** w transakcji: weryfikacja aktora, wersji, zgody, TTL, blokad; po obu zgodach ponowna walidacja całego planu i **atomowa** rezerwacja potrzeby, czasu i budżetu. Ta sama potrzeba nie może mieć dwóch potwierdzonych przypisań. Idempotencja.
- **Role Switch (§5):** tylko przy obustronnym opt-in po obustronnie potwierdzonym wykonaniu; te same ograniczenia co Fusion Engine; brak opt-in lub brak dopasowania = brak sugestii.
- **Dane (§6):** daty ISO 8601 ze strefą lub UTC; **pieniądze w całkowitych groszach**; minuty nieujemne. Stany: Plan `OPEN → CLOSED_TO_JOIN → COMPLETED | CANCELLED`; Need `OPEN → RESERVED → COMPLETED | CANCELLED | EXPIRED`; Assignment `PROPOSED → PARTIALLY_ACCEPTED → CONFIRMED → COMPLETED | DECLINED | CANCELLED | EXPIRED`.
- **Testy akceptacyjne T01–T14 (§12)** to definicja gotowości silnika. Fixtures scenariuszy demo A (Along na mapie kampusu: trasa 8 min, delta 6, razem 14 min, koniec T+29, limit 8 → 3 potrzeby; limit 4 → 2) i B (Together: 10 + 5 min, limit 10 wyklucza paczkę dwóch) muszą przechodzić w testach.

## Backend: gdzie co trafia

| Miejsce | Co tam jest | Zasada |
|---|---|---|
| `app/engine/` | Silnik: czyste funkcje | Bez bazy, HTTP i LLM. Pilnuje tego `tests/test_architecture.py` |
| `app/api/` | Endpointy `/api/...` | Każda grupa to osobny plik z `router`, dopięty w `app/api/__init__.py`. **Nie dopisuj endpointów do `main.py`** |
| `app/db/` | SQLite (`sqlite3`, bez ORM), `schema.sql` | `CREATE TABLE IF NOT EXISTS`; akceptacja i rezerwacja zawsze w `with db.transaction(conn):` |
| `app/ai/` | Opcjonalne podpowiadanie tagów + fallback ręczny (powstanie później) | LLM tylko proponuje tagi/opis, użytkownik potwierdza; działa bez klucza |
| `app/clock.py` | Jedyne źródło czasu | Zawsze `clock.now()`, nigdy `datetime.now()`. Czas z offsetem, w bazie UTC, wyświetlanie Europe/Warsaw. `STYK_NOW` ustawia zegar demo (TTL i scenariusze demo liczone względem T) |

Każdy nowy endpoint i każda funkcja silnika ma test w `backend/tests/`. Fixtury z `tests/conftest.py`
dają każdemu testowi osobną bazę tymczasową (`client`, `conn`), więc testy nie ruszają `backend/styk.db`.

## Frontend: P0 (§8)

- Pięć widoków P0 (plus zakładka Projekty jako P1, §3.4), mobile-first: **Start** („Co i tak robisz?” / „Czego potrzebujesz?”, presety, aktywne dopasowania), **Dodawanie planu/potrzeby** (Along/Together, czas, miejsce, budżet delta, warunki), **Fusion Radar** (dopasowania z wyjaśnieniami, paczka i alternatywy, licznik TTL, porównanie trasy lub oś czasu), **Szczegóły fuzji** (kto, co, gdzie, kiedy, delta, warunki; akceptacja, odmowa, anulowanie, potwierdzenie), **Kolejna fuzja** (prywatna zgoda, Role Switch tylko przy wzajemności).
- Mapa = wizualizacja wyniku silnika, nie losowe pinezki. P0: schemat punktów kampusu **i** lista kroków jako alternatywa dostępna z klawiatury. Together: oś czasu z bazową czynnością i dodatkowymi oknami.
- Dostępność (T14): klawiatura, widoczny focus, etykiety pól, statusy słowami i ikonami (nie tylko kolorem), kontrast AA, reduced motion, licznik TTL bez ciągłych komunikatów czytnika.

## Uruchomienie i testy

```bash
# backend
cd backend
python3 -m venv .venv && source .venv/bin/activate   # Windows: py -m venv .venv; .venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
pytest                                  # testy
ruff check . && ruff format .           # lint + formatowanie (CI sprawdza oba)
uvicorn app.main:app --reload           # http://localhost:8000, dokumentacja API: /docs

# frontend
cd frontend
npm install
npm run lint && npm test                # lint + testy
npm run dev                             # http://localhost:5173
```

Przed PR-em testy folderu, który zmieniasz, muszą przejść lokalnie. CI uruchamia wszystkie na każdym PR.

## Git

- Gałąź z ID taska z ClickUpa: `CU-<taskid>-krotki-opis` (np. `CU-1amqeruwnwz-repo-skeleton`).
- Na `main` tylko przez PR, testy muszą przejść, merge przez squash.
- Commity małe, po polsku albo po angielsku, z opisem „co i dlaczego”.

### Jak nie mieć konfliktów

1. **Nowa gałąź zawsze od świeżego `main`:** `git switch main && git pull`, potem `git switch -c CU-<taskid>-opis`.
2. **Jedna gałąź = jeden subtask.** Gałąź żyje krótko; PR otwieraj, jak tylko efekt działa. Długie gałęzie to pewne konflikty.
3. **Przed otwarciem PR dociągnij `main`:** `git pull origin main`, rozwiąż ewentualne konflikty u siebie, uruchom testy.
4. **Nie formatuj i nie „sprzątaj” cudzych folderów.** Formatter uruchamiaj tylko w swoim folderze.
5. **Pliki zależności mają właściciela:** `backend/requirements*.txt` zmienia B, `frontend/package.json` i `package-lock.json` zmienia C. Konflikt w `package-lock.json`: weź wersję z `main` i uruchom `npm install`.
6. **Pliki wspólne** (`CLAUDE.md`, `README.md`, `.github/`, `.env.example`): małe, osobne zmiany, najlepiej osobnym PR.
7. Nie commituj `.venv/`, `node_modules/`, `dist/`, `*.db`, `.env` (są w `.gitignore`).
8. Agent AI: zanim zmienisz plik spoza folderu z taska, zatrzymaj się i opisz potrzebną zmianę w raporcie.

## Raport po skończonej pracy

Co działa (z dowodem: wynik testów, curl, zrzut ekranu), które testy akceptacyjne T01–T14 przechodzą, co jest mockiem, jak uruchomić, jakie zależności dodano, blokery.
