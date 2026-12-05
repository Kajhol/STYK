# STYK — The Human Potential Engine

> Podaj dalej więcej niż rzecz.

Projekt hackathonowy. Koncept i specyfikacja: [docs/STYK_FINAL.md](docs/STYK_FINAL.md).
_(Opis produktu uzupełni A na koniec hackathonu.)_

## Stack

- **Backend:** Python 3.11+, FastAPI, SQLite, pytest
- **Frontend:** Vite + React + TypeScript, Vitest

## Wymagania

- [Python 3.11+](https://www.python.org/downloads/). Na Windowsie zaznacz w instalatorze „Add python.exe to PATH”.
- [Node.js 22 LTS](https://nodejs.org/) (npm jest w zestawie)
- git

## Uruchomienie lokalne

Potrzebne są **dwa terminale**: jeden na backend, drugi na frontend.

### 1. Backend (terminal 1)

macOS / Linux:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
```

Windows (PowerShell):

```powershell
cd backend
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
```

> Jeśli PowerShell blokuje `Activate.ps1`, uruchom raz:
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

API: <http://localhost:8000/health>, dokumentacja: <http://localhost:8000/docs>.

### 2. Frontend (terminal 2)

Te same komendy na każdym systemie:

```bash
cd frontend
npm install
npm run dev
```

Otwórz <http://localhost:5173>. Strona powinna pokazać „Status API: Działa”.
Vite przekazuje `/api` i `/health` do backendu na `:8000`, więc nic nie trzeba konfigurować.

### Jeden serwer (np. na demo)

```bash
cd frontend && npm run build    # tworzy frontend/dist
cd ../backend && uvicorn app.main:app
```

Backend serwuje wtedy zbudowany frontend pod <http://localhost:8000> (także trasy Reacta po odświeżeniu strony).

### Konfiguracja i zegar demo

Skopiuj `.env.example` do `.env` w katalogu głównym (opcjonalnie, domyślne wartości działają).
Backend sam wczytuje `.env`; zmienne ustawione w terminalu mają pierwszeństwo.

Na demo ustaw stały zegar, żeby dane seed nie były przeterminowane:
`STYK_NOW=2026-12-06T08:00:00+01:00`. Aktualny zegar i tryb demo zwraca <http://localhost:8000/api/meta>.

## Testy

```bash
cd backend && pytest && ruff check . && ruff format --check .   # backend
cd frontend && npm run lint && npm test                          # frontend
```

CI (GitHub Actions) uruchamia to samo na każdym PR.

## Struktura repo

| Folder | Właściciel | Zawartość |
|---|---|---|
| `backend/` | B | FastAPI, silnik, baza (SQLite), testy |
| `frontend/` | C | Vite + React + TS, design tokens w `src/styles/tokens.css` |
| `contract/` | B + C | Kontrakt API i fixtures JSON (zmiany osobnym PR) |
| `docs/` | A | Specyfikacja, materiały do pitchu |

Zasady pracy z gitem i dla agentów AI: [CLAUDE.md](CLAUDE.md).
