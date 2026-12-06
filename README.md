<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/media/styk-header-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./docs/media/styk-header-light.svg">
  <img alt="STYK: idziesz i tak? Zabierz coś po drodze. Trasa po kampusie z trzema prośbami, +6 min z 8 min zapasu, na końcu obie osoby klikają „tak”." src="./docs/media/styk-header-dark.svg" width="100%">
</picture>

<p align="center">
  <a href="docs/media/styk-przelot.mp4"><img src="https://img.shields.io/badge/%E2%96%B6_Film-przelot_przez_aplikacj%C4%99-00875a?style=for-the-badge" alt="Film z przelotu przez aplikację"></a>
  <img src="https://img.shields.io/badge/Hackathon-Nie_marnuj_%E2%80%94_podaj_dalej-2457d6?style=for-the-badge" alt="Hackathon: Nie marnuj — podaj dalej">
  <a href="https://github.com/Kajhol/STYK/actions/workflows/ci.yml"><img src="https://github.com/Kajhol/STYK/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python_3.11+-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3.11+">
  <img src="https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite">
  <img src="https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Vite-0f1a1c?style=flat-square&logo=vite&logoColor=FFC21A" alt="Vite">
  <img src="https://img.shields.io/badge/pytest_%2B_Vitest-0f1a1c?style=flat-square&logo=pytest&logoColor=white" alt="pytest i Vitest">
</p>

> To, co dla Ciebie jest codziennością, dla kogoś innego może być rozwiązaniem problemu.

STYK łączy to, co ktoś **i tak robi**, z drobną potrzebą kogoś innego na tym samym kampusie.
Idziesz do Żabki? Przy okazji weźmiesz komuś wodę na laborki. Uczysz się w bibliotece? Ktoś może dołączyć na pół godziny.
Nie tworzymy nowej usługi ani kuriera: wykorzystujemy minuty i miejsca, które już są w czyimś dniu.

Projekt hackathonowy, hasło: **„Nie marnuj — podaj dalej”**.

<p align="center">
  <img src="docs/media/ekran-start.png" width="260" alt="Ekran „Twój dzień”: dodaj, co robisz, poproś o coś, jak działa STYK w trzech krokach">
  <img src="docs/media/ekran-po-drodze.png" width="260" alt="Po drodze: plan „Idę do Żabki, potem na wydział”, +3 min, trasa na mapie kampusu w 3D">
  <img src="docs/media/ekran-razem.png" width="260" alt="Fuzje Razem: Twoje okienka i czynności innych, do których możesz dołączyć">
</p>

Film z przelotu przez aplikację: [docs/media/styk-przelot.mp4](docs/media/styk-przelot.mp4)

## Jak to działa

1. **Robisz coś i tak.** Wrzucasz, dokąd idziesz albo co robisz, i ile minut możesz dorzucić.
2. **Ktoś się podpina.** STYK dobiera prośby innych, które naprawdę się zmieszczą: na trasie, w czasie, w Twoim zapasie minut i złotówek.
3. **Styk.** Obie osoby klikają „tak”. Dopiero wtedy rezerwujemy.

## Funkcje

| | Co robi | Przykład z demo |
|---|---|---|
| **Po drodze** (Fusion Along) | Trasa po kampusie i drobne prośby po drodze. Kilka próśb łączy w jedną trasę. | Trasa trwa normalnie 8 min. Z 3 prośbami 14 min, czyli +6 min z 8 min zapasu. Przy zapasie 4 min zostają 2 prośby, przeliczone od razu. |
| **Razem** (Fusion Together) | Czynność w jednym miejscu, do której można dołączyć: nauka, gotowanie, sprzęt. Dołączający są po kolei, po głównej czynności. | Ktoś się uczy w Bibliotece (B19). Widzisz, czy i kiedy się zmieścisz, zanim poprosisz. |
| **Jeszcze raz** (Role Switch) | Po wspólnie potwierdzonej pomocy oboje mogą po cichu zaznaczyć „chętnie znowu”. Kolejną okazję pokazujemy tylko przy wzajemności, najchętniej z odwróconymi rolami. | Jedna strona zaznacza: nic się nie dzieje i druga osoba tego nie widzi. Obie zaznaczają: pojawia się „Tym razem odwrotnie”. |
| **Projekty** | Szukanie ekipy do projektów technicznych: druk 3D, programowanie, elektronika. Autor decyduje o zgłoszeniach. | Zgłaszasz się do projektu, autor przyjmuje. |

### Zakładki w aplikacji

| Zakładka | Co tam jest |
|---|---|
| **Twój dzień** | Start: „Dodaj, co robisz” i „Poproś o coś”, mapa dnia, sprawy czekające na Ciebie, „Jak działa STYK” w trzech krokach. |
| **Moje sprawy** | Wszystko, co wrzucasz. Na każdej karcie od razu widać, kto pasuje i ile minut to kosztuje. Po kliknięciu: najlepsza paczka próśb, opcje pojedynczo, powody odrzuceń oraz trasa na mapie albo oś czasu. |
| **Fuzje** | Razem i Po drodze: czynności innych, do których możesz dołączyć, Twoje okienka z prośbami i wszystko, co czeka na „tak”. |
| **Jeszcze raz** | Ciche „chętnie znowu” i kolejna okazja przy wzajemnej zgodzie. |
| **Projekty** | Ogłoszenia projektów i zgłoszenia do ekipy. |

## Co jest pod spodem

- **Prawdziwa mapa kampusu Politechniki Śląskiej.** 41 budynków i 50 wejść narysowanych ręcznie, dopasowanych do OpenStreetMap (mediana odchyłki 5,1 m). Wysokości budynków do widoku 3D pochodzą z modeli GUGiK. Trasy liczy algorytm Dijkstry po grafie przejść między budynkami, nie linia prosta. Szczegóły: [backend/data/campus/README.md](backend/data/campus/README.md).
- **Deterministyczny silnik** ([backend/app/engine/](backend/app/engine/)). Czyste funkcje bez bazy i HTTP. Sprawdza twarde warunki: miejsce, czas, sprzęt, zapas minut, limit wydatków i blokady. Przeszukuje do 8 kandydatów i 255 kombinacji, a potem układa ranking: więcej próśb, mniej minut, najbliższy termin.
- **Uczciwa rezerwacja.** Rezerwujemy dopiero po dwóch „tak”, w jednej transakcji SQLite. Ta sama prośba nie zostanie zarezerwowana dwa razy, a ponowne kliknięcie nie tworzy duplikatu. Termin zapisów sprawdza serwer na swoim zegarze, nie licznik w przeglądarce.
- **AI tylko jako pomocnik.** Opcjonalny model językowy niczego nie liczy i nic nie dodaje sam: każdą podpowiedź użytkownik zatwierdza. Bez klucza API te same podpowiedzi dają jawne reguły w kodzie, więc demo działa zawsze. Podpowiedzi:
  - **opis po swojemu:** z luźnego opisu powstaje szkic prośby (rodzaj pomocy, miejsce, czas), z oznaczeniem, które pola podpowiedziano;
  - **co jeszcze możesz zaoferować:** przy dodawaniu planu, np. idąc do sklepu, możesz też przynieść komuś zakupy;
  - **prawie pasuje:** prośby różniące się tylko podobnym rodzajem pomocy, pokazane osobno, a nie jako dopasowanie;
  - **wyjaśnij w skrócie:** wynik dopasowania jednym zdaniem, z liczbami ze STYK;
  - **jak ostatnio:** po kilku podobnych prośbach w tygodniu jeden klik wypełnia formularz, bez uczenia maszynowego, na Twojej własnej historii;
  - **fuzje zainteresowań:** dwie różne zajawki i jedna wspólna aktywność, z jawnej tabeli par.
- **Logowanie kontem uczelnianym (opcjonalne).** Microsoft Entra ID (OIDC + PKCE). Odznaka znaczy „zalogowany kontem Polsl”, a nie „zweryfikowany w USOS”. Demo działa na kontach demo.
- **Dostępność.** Obsługa klawiaturą, lista kroków jako alternatywa dla mapy, statusy opisane słowami, a nie tylko kolorem, oraz tryb ograniczonego ruchu.

## Czego świadomie nie robimy

Nie jesteśmy marketplace'em, kurierem, bankiem czasu ani aplikacją randkową. Nie ma rankingów popularności ani „długów” za pomoc.
Używamy tylko publicznych punktów kampusu, bez śledzenia lokalizacji na żywo. Nie przyjmujemy kodów odbioru, haseł ani płatności.
Minuty pokazujemy jako szacunek i nie twierdzimy, że coś oszczędziliśmy.

## Jakość

- **1350 testów backendu** (pytest) i **92 testy frontendu** (Vitest + Testing Library). CI na GitHub Actions uruchamia je na każdym PR.
- Wszystkie 14 testów akceptacyjnych ze specyfikacji (T01–T14) mają pokrycie w testach automatycznych. Oba scenariusze demo (Po drodze: 8 → 14 min; Razem: 10 + 5 min) są sprawdzane w testach.
- Praca przez pull requesty: 69 zmergowanych PR-ów, CI na każdym z nich.

Osoby i prośby w demo są **fikcyjne**. Mapa kampusu jest prawdziwa.

## Uruchomienie

Wymagania: [Python 3.11+](https://www.python.org/downloads/) (na Windowsie zaznacz „Add python.exe to PATH”), [Node.js 22 LTS](https://nodejs.org/), git.

### Demo na jednym serwerze

```bash
cd frontend
npm install
npm run build              # tworzy frontend/dist

cd ../backend
python -m venv .venv       # Windows: py -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app
```

Otwórz <http://localhost:8000>. Pusta baza sama dostaje dane demo kampusu. Konto demo zmienisz w prawym górnym rogu.

> Jeśli PowerShell blokuje `Activate.ps1`, uruchom raz: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

Opcjonalnie skopiuj `.env.example` do `.env`. Domyślne wartości działają. `STYK_NOW=2026-12-06T10:00:00+01:00` ustawia stały zegar demo.
Reset danych demo: przycisk w Ustawieniach albo `POST /api/demo/showcase`.
Szybka kontrola przed prezentacją: `cd backend && python -m app.demo_check`.

### Tryb developerski (dwa terminale)

```bash
cd backend && pip install -r requirements-dev.txt && uvicorn app.main:app --reload   # :8000, API w /docs
cd frontend && npm install && npm run dev                                           # :5173, proxy /api do :8000
```

### Testy

```bash
cd backend && pytest && ruff check . && ruff format --check .
cd frontend && npm run lint && npm test
```

## Struktura repo

| Folder | Zawartość |
|---|---|
| [`backend/`](backend/) | FastAPI, silnik ([`app/engine/`](backend/app/engine/)), SQLite, mapa kampusu, testy |
| [`frontend/`](frontend/) | Vite + React + TypeScript, design tokens w `src/styles/tokens.css` |
| [`contract/`](contract/) | Kontrakt API ([`api.md`](contract/api.md)) i fixtures JSON wspólne dla backendu i frontendu |
| [`docs/`](docs/) | Specyfikacja ([`FUSION_Concept.md`](docs/FUSION_Concept.md), nazwa robocza FUSION) i materiały do prezentacji |

Zasady pracy zespołu i agentów AI: [CLAUDE.md](CLAUDE.md).

---

Nazwy budynków i skala mapy: © OpenStreetMap contributors, licencja ODbL. Wysokości budynków: GUGiK (modele 3D budynków LoD1).
