# STYK — The Human Potential Engine

> Podaj dalej więcej niż rzecz.

Projekt hackathonowy. Koncept i specyfikacja: [docs/STYK_FINAL.md](docs/STYK_FINAL.md).
_(Opis produktu uzupełni A na koniec hackathonu.)_

## Wymagania

- Python 3.11 lub nowszy
- git

Node.js nie jest potrzebny.

## Uruchomienie lokalne

```bash
git clone https://github.com/Kajhol/STYK.git
cd STYK
cp .env.example .env            # opcjonalnie, domyślne wartości działają

cd backend
python3 -m venv .venv
source .venv/bin/activate       # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt

uvicorn app.main:app --reload
```

Otwórz <http://localhost:8000>. Strona powinna pokazać „Status API: działa”.
Health check: <http://localhost:8000/health>. Dokumentacja API: <http://localhost:8000/docs>.

### Frontend osobno (opcjonalnie)

Gdy C chce pracować nad frontendem niezależnie od backendu:

```bash
python3 -m http.server 5173 -d frontend
```

Frontend na porcie 5173 łączy się z API pod `http://localhost:8000` (CORS jest skonfigurowany).

## Testy

```bash
cd backend
pytest
```

## Struktura repo

| Folder | Właściciel | Zawartość |
|---|---|---|
| `backend/` | B | FastAPI, silnik, baza (SQLite), testy |
| `frontend/` | C | HTML/CSS/JS bez kroku budowania |
| `contract/` | B + C | Kontrakt API i fixtures JSON (zmiany osobnym PR) |
| `docs/` | A | Specyfikacja, materiały do pitchu |

Zasady pracy z gitem i dla agentów AI: [CLAUDE.md](CLAUDE.md).
