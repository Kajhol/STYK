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
5. Minimalne zależności. Nową zależność dopisz do `backend/requirements.txt` i wspomnij w opisie PR.
6. Frontend **bez kroku budowania** (czysty HTML/CSS/JS, moduły ES). Nie dodawaj Node.js, npm ani bundlera.
7. Nie twierdź, że coś działa, dopóki tego nie uruchomisz i nie przetestujesz.

## Stack

- Backend: Python 3.11+, FastAPI, SQLite, pytest. Kod w `backend/app/`, testy w `backend/tests/`.
- Frontend: statyczne pliki w `frontend/`, serwowane przez backend pod `/` (albo osobno na porcie 5173).
- Silnik (Fusion, ograniczenia, ranking, symulator) to czyste funkcje w `backend/app/engine/`, testowane niezależnie od API.

## Uruchomienie i testy

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
pytest                                  # testy
uvicorn app.main:app --reload           # http://localhost:8000 (API + frontend)
```

Przed PR-em: `pytest` musi przejść lokalnie. CI uruchamia te same testy na każdym PR.

## Git

- Gałąź z ID taska z ClickUpa: `CU-<taskid>-krotki-opis` (np. `CU-1amqeruwnwz-repo-skeleton`).
- Na `main` tylko przez PR, testy muszą przejść, merge przez squash.
- Commity małe, po polsku albo po angielsku, z opisem „co i dlaczego”.

## Raport po skończonej pracy

Co działa (z dowodem: wynik testów, curl, zrzut ekranu), co jest mockiem, jak uruchomić, jakie zależności dodano, blokery.
