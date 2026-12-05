# STYK — instrukcje dla agentów AI (Claude Code, Codex, Cursor itd.)

Koncept i specyfikacja: [docs/STYK_FINAL.md](docs/STYK_FINAL.md). Przeczytaj odpowiednią sekcję, zanim zaczniesz.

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
3. **Zakaz hardkodowania wyników** (liczników, dopasowań, odpowiedzi API pod demo). Wyniki liczy prawdziwy silnik na danych z bazy. Seed demo jest jawnie oznaczony jako syntetyczny.
4. **Żadnych sekretów w repo.** Konfiguracja przez zmienne środowiskowe, wzór w `.env.example`. Aplikacja działa bez klucza LLM.
5. Minimalne zależności. Nową zależność dopisz do `backend/requirements.txt` albo `frontend/package.json` i wspomnij w opisie PR.
6. Frontend: kolory, odstępy, promienie i ruch **tylko z tokenów** w `frontend/src/styles/tokens.css`. Jeden styl przycisku (`.btn`) i karty (`.card`) w `base.css`. Nie dodawaj drugiej biblioteki UI ani CSS-frameworka bez zgody C. Bez fioletu.
7. Zespół pracuje na macOS i Windows: komendy i skrypty muszą działać na obu (skrypty npm/Python zamiast bash, ścieżki przez `pathlib`/`path`).
8. Nie twierdź, że coś działa, dopóki tego nie uruchomisz i nie przetestujesz.

## Stack

- Backend: Python 3.11+, FastAPI, SQLite, pytest. Kod w `backend/app/`, testy w `backend/tests/`.
- Frontend: Vite + React + TypeScript w `frontend/`, testy Vitest + Testing Library. Wywołania API tylko przez `frontend/src/api/`. Dev na :5173 z proxy do backendu; `npm run build` tworzy `frontend/dist`, który backend serwuje pod `/`.
- Silnik (Fusion, ograniczenia, ranking, symulator) to czyste funkcje w `backend/app/engine/`, testowane niezależnie od API.

## Backend: gdzie co trafia

| Miejsce | Co tam jest | Zasada |
|---|---|---|
| `app/engine/` | Silnik: czyste funkcje | Bez bazy, HTTP i LLM. Pilnuje tego `tests/test_architecture.py` |
| `app/api/` | Endpointy `/api/...` | Każda grupa to osobny plik z `router`, dopięty w `app/api/__init__.py`. **Nie dopisuj endpointów do `main.py`** |
| `app/db/` | SQLite (`sqlite3`, bez ORM), `schema.sql` | `CREATE TABLE IF NOT EXISTS`; akceptacja i rezerwacja zawsze w `with db.transaction(conn):` |
| `app/ai/` | Parser LLM + fallback regułowy (powstanie później) | LLM tylko proponuje, kod waliduje; działa bez klucza |
| `app/clock.py` | Jedyne źródło czasu | Zawsze `clock.now()`, nigdy `datetime.now()`. Czas z offsetem, w bazie UTC, wyświetlanie Europe/Warsaw. `STYK_NOW` ustawia zegar demo |

Każdy nowy endpoint i każda funkcja silnika ma test w `backend/tests/`. Fixtury z `tests/conftest.py`
dają każdemu testowi osobną bazę tymczasową (`client`, `conn`), więc testy nie ruszają `backend/styk.db`.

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

Co działa (z dowodem: wynik testów, curl, zrzut ekranu), co jest mockiem, jak uruchomić, jakie zależności dodano, blokery.
