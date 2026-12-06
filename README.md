# STYK — Share what you already do

> To, co dla Ciebie jest codziennością, dla kogoś innego może być rozwiązaniem problemu.

Projekt hackathonowy (hasło: „Nie marnuj — podaj dalej”). STYK łączy to, co ktoś i tak robi, z tym,
czego ktoś inny potrzebuje:

- **Fusion Along**: „pomogę Ci po drodze”. Idziesz na ksero, a silnik dobiera drobne potrzeby po trasie w Twoim limicie dodatkowych minut.
- **Fusion Together**: „użyjmy tego razem”. Szyjesz o 18:00, a ktoś w tym czasie naprawi spodnie na Twojej maszynie.
- **Role Switch**: po wykonanej pomocy i obustronnej zgodzie silnik szuka kolejnej okazji, w której role się odwracają.
- **Projekty (P1)**: zakładka do szukania ludzi do projektów technicznych (CAD i druk 3D, programowanie, elektronika) na kampusie.

Koncept i specyfikacja: [docs/FUSION_Concept.md](docs/FUSION_Concept.md) (nazwa robocza w dokumencie: FUSION; produkt to STYK).
Dane demo są fikcyjne.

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

Otwórz <http://localhost:5173>. Zobaczysz ekran **Twój dzień** z kontami demo (dane fikcyjne; domyślnie aplikacja łączy się z backendem przez proxy Vite `/api`, a tryb atrapy włącza jawnie `VITE_API_MODE=fixture`).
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
`STYK_NOW=2026-12-06T10:00:00+01:00`. Aktualny zegar i tryb demo zwraca <http://localhost:8000/api/meta>.
Pusta baza przy starcie dostaje bogaty seed kampusu (`POST /api/demo/showcase`); do samego minimalnego resetu scenariuszy A/B służy `POST /api/demo/reset` lub przycisk w Ustawieniach.

Szybka kontrola przed prezentacją (przy uruchomionym backendzie i zbudowanym `frontend/dist`):

```bash
cd backend && python -m app.demo_check
```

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
