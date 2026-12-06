# Kontrakt API STYK (v0.1)

Źródło: [docs/FUSION_Concept.md](../docs/FUSION_Concept.md) §6 (model i stany), §7 (API), §9 (scenariusze demo).
Przykładowe odpowiedzi: [`fixtures/`](fixtures/). Każdy ekran z §8 da się zbudować wyłącznie z nich.

Zmiana kontraktu = osobny PR tylko w `contract/`, zatwierdzony przez B i C.

## Konwencje

| Co | Zasada |
|---|---|
| Prefiks | Wszystkie endpointy pod `/api` (np. `GET /api/places`). |
| Nazwy pól | `snake_case` w JSON. |
| Daty | ISO 8601 **z offsetem** (`2026-12-06T10:15:00+01:00`). Serwer przechowuje UTC, UI wyświetla Europe/Warsaw. |
| Pieniądze | Całkowite grosze, pola `*_grosz`. |
| Minuty | Liczby całkowite ≥ 0. Szacunki oznaczone `"estimated": true`. |
| Tryb | `mode`: `ALONG` \| `TOGETHER`; `allowed_modes`: jedna lub obie wartości. |
| Wersje | `version` na planie, potrzebie i przypisaniu. Decyzja wysyła wersję, którą widział użytkownik; inna wersja → `409 VERSION_CONFLICT`. |
| Dane demo | Fikcyjne. Odpowiedzi nie zawierają pokoi, adresów prywatnych ani lokalizacji na żywo; `places` to publiczne punkty (wejścia budynków) z mapy kampusu, x/y w siatce 0–100, nie GPS. |

### Konto demo (zamiast logowania w MVP)

Nagłówek **`X-Demo-User: u_julia`** na każdym żądaniu, które dotyczy użytkownika. Brak nagłówka tam, gdzie jest wymagany → `401 UNAUTHENTICATED`.
Serwer bierze aktora wyłącznie z nagłówka (nie z body). W produkcji zastąpi go prawdziwa sesja.

### Logowanie kontem Polsl (opcjonalne, obok konta demo)

Student loguje się kontem `@student.polsl.pl` (pracownik `@polsl.pl`) przez Microsoft Entra ID, u Polsl dalej przez ADFS uczelni; STYK nie widzi hasła.
Po logowaniu serwer ustawia ciasteczko **`styk_session`** (HttpOnly, SameSite=Lax) i bierze aktora z niego. Kolejność: sesja, potem `X-Demo-User`.
Bez `STYK_MS_CLIENT_ID` logowanie jest wyłączone (`GET /api/auth/providers` → `microsoft: false`), a wszystko działa na kontach demo (T13).
Logowanie to benefit (odznaka), nie warunek korzystania z apki. Odznaka znaczy „zalogowany kontem Polsl”, nie „zweryfikowany w USOS”.

- Start: przeglądarka przechodzi (pełna nawigacja, nie `fetch`) na `GET /api/auth/microsoft/login`.
- Powrót: serwer przekierowuje na `STYK_APP_URL` z `?login=ok` albo `?login_error=KOD` (`MS_DENIED` + `ms_error`, np. `consent_required` gdy uczelnia wymaga zgody administratora; `STATE_MISMATCH`; `TOKEN_EXCHANGE_FAILED`; `TOKEN_INVALID`; `WRONG_TENANT`; `DOMAIN_NOT_ALLOWED`).
- `verification` w `GET /api/me`: `null` dla kont demo, inaczej `{provider: "microsoft", email, affiliation: "student" | "staff", verified_at}`.

### Błędy

Zawsze ten sam kształt ([`fixtures/errors.json`](fixtures/errors.json)):

```json
{ "error": { "status": 409, "code": "PLAN_EXPIRED", "message": "Czas na dołączenie minął. Potrzeba wraca do puli.", "details": {} } }
```

| Status | `code` | Kiedy |
|---|---|---|
| 400 | `VALIDATION` | Złe dane; `details.fields` mapuje pole → komunikat do pokazania przy polu |
| 401 | `UNAUTHENTICATED` | Brak sesji i `X-Demo-User` |
| 404 | `AUTH_DISABLED` | Logowanie Microsoft nie jest skonfigurowane (brak `STYK_MS_CLIENT_ID`) |
| 403 | `FORBIDDEN` | Aktor nie jest stroną (np. cudza fuzja, nie-gospodarz wybiera potrzeby) |
| 404 | `NOT_FOUND` | Brak zasobu |
| 409 | `PLAN_EXPIRED` | Po `accept_until` (TTL sprawdza serwer, T07) |
| 409 | `NEED_RESERVED` | Potrzeba ma już potwierdzone przypisanie (T09) |
| 409 | `VERSION_CONFLICT` | Plan/potrzeba/przypisanie zmieniły się od odczytu (T10) |
| 409 | `OVER_BUDGET` | Wybór gospodarza przekracza limit dodatkowego czasu |
| 409 | `OWN_PLAN` | Prośba o dołączenie do własnego planu (Okienka) |
| 409 | `NOT_FEASIBLE` | Prośba o dołączenie nie mieści się teraz w planie; `details.code` to kod przyczyny z silnika (`TIME_WINDOW`, `OVER_COST`, `CAPACITY`…), `message` to jej opis |
| 409 | `OWN_PROJECT` | Autor zgłasza się do własnego projektu (Projekty) |
| 409 | `PROJECT_FULL` | Projekt ma komplet osób: nowe zgłoszenie albo przyjęcie ponad `spots` (Projekty) |
| 409 | `NOT_PENDING` | Zgłoszenie do projektu jest już rozpatrzone albo wycofane (Projekty) |

`message` jest po polsku i nadaje się do pokazania użytkownikowi.

## Stany (§6)

- **Plan:** `OPEN` → `CLOSED_TO_JOIN` → `COMPLETED`; albo `CANCELLED`. Zamknięcie dołączania (TTL) nie kończy realizacji.
- **Need:** `OPEN` → `RESERVED` → `COMPLETED`; albo `CANCELLED` / `EXPIRED`. Anulowanie rezerwacji wraca do `OPEN`, jeśli deadline nie minął.
- **Assignment:** `PROPOSED` → `PARTIALLY_ACCEPTED` → `CONFIRMED` → `COMPLETED`; albo `DECLINED` / `CANCELLED` / `EXPIRED`.
  `host_decision` i `requester_decision`: `PENDING` | `ACCEPTED` | `DECLINED`. `COMPLETED` dopiero po obu potwierdzeniach wykonania (T11).
- **Fusion:** paczka przypisań; jej status to agregat, nie źródło prawdy o rezerwacji.

## Kody przyczyn odrzucenia (`rejected[].code`)

`MODE_MISMATCH`, `TAG_MISMATCH`, `PLACE_NOT_ALLOWED`, `TIME_WINDOW`, `OVER_BUDGET`, `OVER_COST`, `CAPACITY`, `PLAN_EXPIRED`, `NEED_RESERVED`, `BLOCKED`.
Każde odrzucenie ma też `reason` po polsku. Tekst `reason` i `explanation` generuje silnik; w fixtures to przykłady, UI nie porównuje ich dosłownie (opiera się na `code`). Przy `BLOCKED` reason jest neutralny („Niedostępne”) i nie zdradza, kto kogo zablokował.

## Obiekty

### Plan ([`fixtures/plan-along_01.json`](fixtures/plan-along_01.json))

`id, host {id, display_name}, community_id, mode, action_tag, title, created_at, start_at, base_end_at, accept_until, extra_budget_minutes, max_requests, max_cost_grosz, place_ids[], allowed_detour_place_ids[], capabilities[], conditions[], status, version`

- Along: `place_ids` to trasa bazowa w kolejności. Together: jeden punkt.
- `capabilities[]`: `{tag, type: TASK|ITEM|SKILL, label, quantity, conditions}`.
- `accept_until = min(created_at + ttl_minutes, start_at)` (§4.5).

### Need

`id, requester {id, display_name}, community_id, title, required_tags[], allowed_modes[], service_place_id, handover_place_id|null, earliest_at, deadline_at, service_minutes, quantity, estimated_cost_grosz, max_cost_grosz, status, version`

### Option (wykonalna propozycja dla zestawu potrzeb)

`need_ids[], needs[], baseline_minutes, proposed_minutes, delta_minutes, estimated: true, start_at, end_at, steps[], explanation`

- `steps[]`: `{kind: BASE|EXTRA, place_id, start_at, end_at, label, need_ids[]}`. Along: kolejne punkty trasy (schemat + lista kroków). Together: bazowa czynność i sekwencyjne okna (oś czasu).
- Along: `delta = proposed − baseline`, wspólny punkt liczony raz, obsługa każdej potrzeby osobno; czekanie gospodarza do `earliest_at` wlicza się w deltę.
- Together: też `delta = proposed − baseline`, czyli czas, o który gospodarz zostaje dłużej: okna obsługi jedno po drugim od końca bazowej czynności plus ewentualne czekanie na kolejną osobę. Bez przerw to suma minut obsługi (Julia + Adam = 10 + 5); Adam sam przychodzi o 18:55, więc +15.

### Assignment ([`fixtures/assignment-confirmed.json`](fixtures/assignment-confirmed.json))

`id, fusion_id, plan, need, need_version, status, host_decision, requester_decision, proposed_start_at, proposed_end_at, extra_minutes, estimated_cost_grosz, host_confirmed_at|null, requester_confirmed_at|null, version`

## Endpointy

| Metoda i ścieżka | `X-Demo-User` | Request | Odpowiedź (fixture) |
|---|---|---|---|
| `GET /api/demo/users` | nie | — | `demo-users.json` |
| `POST /api/demo/reset` | nie | — | `demo-reset.json`: przywraca seed scenariuszy A i B |
| `GET /api/places` | nie | — | `places.json` (punkty + krawędzie: minuty pieszo z mapy kampusu) |
| `GET /api/map` | nie | — | Geometria mapy kampusu w metrach: budynki, wejścia, punkty, trasy A* (opis niżej) |
| `GET /api/presets` | nie | — | `presets.json` |
| `GET /api/auth/providers` | nie | — | `{microsoft: bool, demo: bool}`: czy pokazać przycisk „Zaloguj przez Microsoft” |
| `GET /api/auth/microsoft/login` | nie | — | `302` do Microsoftu (nawigacja przeglądarki); `404 AUTH_DISABLED` bez konfiguracji |
| `GET /api/auth/microsoft/callback` | nie | `?code&state` od Microsoftu | `302` na `STYK_APP_URL?login=ok` + ciasteczko `styk_session`, albo `?login_error=KOD` |
| `POST /api/auth/logout` | — | — | `{ok: true}`; usuwa sesję i ciasteczko |
| `GET /api/me` | tak (sesja lub demo) | — | `{id, display_name, verification}` |
| `GET /api/me/home` | tak | — | `{plans: Plan[], needs: Need[], assignments_to_decide: Assignment[]}`: aktywne rzeczy aktora |
| `POST /api/plans` | tak | `{mode, preset_id?, title, start_at, base_end_at?, place_ids[], allowed_detour_place_ids[]?, capability_tags[], extra_budget_minutes, ttl_minutes, max_requests, max_cost_grosz, conditions[]}` | `201 {plan}` (`plan-along_01.json`); zasady pól pod tabelą |
| `PATCH /api/plans/{id}` | tak (gospodarz) | `{version, ...pola do zmiany}` | `{plan}`; unieważnia niepotwierdzone, niezgodne sugestie |
| `GET /api/plans/{id}` | tak | — | `{plan}` |
| `POST /api/needs` | tak | `{title, required_tags[], allowed_modes[], service_place_id, handover_place_id?, earliest_at, deadline_at, service_minutes, quantity, estimated_cost_grosz, max_cost_grosz}` | `201 {need}` |
| `PATCH /api/needs/{id}` | tak (autor) | `{version, ...}` | `{need}` |
| `GET /api/plans/{id}/matches?extra_budget_minutes=4` | tak | parametr opcjonalny = **podgląd bez zapisu** (`preview: true`) | `matches-along_01-budget8.json`, `…-budget4.json`, `matches-together_01-limit15.json`, `…-limit10.json` |
| `GET /api/plans/{id}/matches?need_ids=a,b` | tak (gospodarz) | wybór gospodarza; `best` liczone dla tego zestawu (może przekroczyć limit, wtedy UI blokuje „Zaproponuj”) | jak wyżej |
| `GET /api/needs/{id}/matches` | tak (autor) | — | `need-matches-pants_01.json`, `need-matches-waiting.json` |
| `GET /api/windows?mode=ALONG\|TOGETHER` | tak | `mode` opcjonalny | `windows-together-julia.json`, `windows-together-ola-requests.json`: okienka innych osób do dołączenia i moje okienka z prośbami (opis niżej) |
| `POST /api/plans/{id}/join` | tak (nie-gospodarz) | `{plan_version, need_id}` albo `{plan_version, need: {...}}`, opcjonalnie `dry_run: true` | `201 join-created-pants_01.json`; `dry_run` → `200 join-preview-pants.json` bez zapisu (opis niżej) |
| `POST /api/fusions` | tak (gospodarz) | `{plan_id, plan_version, need_ids[], extra_budget_minutes}` | `201 fusion-created.json`; gospodarz wybierając akceptuje (`host_decision: ACCEPTED`) |
| `GET /api/assignments` | tak | — | `{assignments: Assignment[]}` aktora (jako gospodarz lub potrzebujący) |
| `GET /api/assignments/{id}` | tak (strona) | — | `assignment-*.json` |
| `POST /api/assignments/{id}/accept` | tak (strona) | `{version}` | `assignment-partially_accepted.json` albo `assignment-confirmed.json` (+ `reservation`) |
| `POST /api/assignments/{id}/decline` | tak (strona) | `{version}` | `{assignment}` ze statusem `DECLINED` |
| `POST /api/assignments/{id}/cancel` | tak (strona) | `{version}` | `{assignment}` `CANCELLED`; potrzeba wraca do `OPEN`, jeśli deadline nie minął |
| `POST /api/assignments/{id}/complete` | tak (strona) | — | `{assignment}`; `COMPLETED` dopiero po obu stronach (`assignment-completed.json`). Tylko z `CONFIRMED`, inaczej `409 NOT_CONFIRMED`. Drugie potwierdzenie tej samej osoby nic nie zmienia |
| `GET /api/follow-ups/consents` | tak | — | `{consents: [{completed_assignment_id, other_user, opt_in, updated_at}]}`: **tylko zgody aktora** |
| `POST /api/assignments/{id}/follow-up` | tak (strona, po `COMPLETED`) | `{opt_in: true\|false}` | `follow-up-consent-ola.json`; przed `COMPLETED` `409 NOT_COMPLETED`; `opt_in: false` wycofuje zgodę |
| `GET /api/follow-ups` | tak | — | `follow-ups-mutual.json` przy obustronnej zgodzie i realnym dopasowaniu; w każdym innym przypadku dokładnie `{"suggestions": []}` (`follow-ups-one-sided.json` bez pola `note`, które jest tylko opisem fixture). Najwyżej jedna sugestia na parę osób, odwrócenie ról ma pierwszeństwo |

### Okienka i dołączanie (`/api/windows`, `/api/plans/{id}/join`)

Zakładka Fuzje ma dwa ekrany: **Razem** (`mode=TOGETHER`) i **Po drodze** (`mode=ALONG`). Wariant pośredni: pokazujemy
**czynności**, nie profile. Okienko to otwarty plan innej osoby (publiczny punkt, czas, co udostępnia); każde „Dołącz”
liczy silnik na aktualnych rezerwacjach. Bez rankingów osób, bez ocen, bez płatności.

`GET /api/windows?mode=` → `{mode, windows: WindowView[], mine: MyWindow[]}`

- `windows`: plany innych osób ze statusem `OPEN` i `now < accept_until`, bez zablokowanych (bez ujawniania blokady).
  Najpierw te, w których silnik znalazł potrzebę aktora, potem po `start_at`.
  `WindowView = {plan, free_minutes, spots_left, taken: [{start_at, end_at}], suggestions: [{need, option}], my_request: Assignment|null}`.
  - `free_minutes = extra_budget_minutes − minuty potwierdzonych rezerwacji`, `spots_left = max_requests − liczba rezerwacji`.
  - `taken`: same godziny potwierdzonych okien, **bez nazwisk** (oś czasu Together).
  - `suggestions`: otwarte potrzeby aktora, które silnik uznał teraz za wykonalne w tym planie (ta sama walidacja co `join`).
  - `my_request`: aktywne (`PROPOSED`/`PARTIALLY_ACCEPTED`/`CONFIRMED`) przypisanie aktora w tym planie albo `null`.
- `mine`: plany aktora (`OPEN`, okno z budżetem jeszcze trwa).
  `MyWindow = {plan, free_minutes, spots_left, taken, requests: [{assignment, check}], assignments: Assignment[]}`.
  - `requests`: przypisania czekające na decyzję gospodarza; `check` to **żywa** ocena silnika, czy przyjęcie teraz się zmieści:
    `{fits, code|null, reason|null, start_at|null, end_at|null, extra_minutes|null, moved}`. `extra_minutes` to koszt krańcowy
    po już potwierdzonych osobach (Adam po Julii: +5, nie +15). `moved: true` = okno przesunie się i potrzebujący musi zgodzić się ponownie.
  - `assignments`: pozostałe aktywne w tym planie (czekające na potrzebującego, potwierdzone, wykonane).

`POST /api/plans/{id}/join` (prośba o dołączenie; zgoda potrzebującego)

- Body: `plan_version` i **dokładnie jedno** z: `need_id` (własna otwarta potrzeba) albo
  `need: {title, capability_tag, service_minutes, earliest_at?, deadline_at?, service_place_id?, handover_place_id?, estimated_cost_grosz?, max_cost_grosz?}`.
  - `capability_tag`: jedna ze zdolności planu (`plan.capabilities[].tag`); staje się `required_tags` nowej potrzeby, `allowed_modes = [plan.mode]`.
  - Together: punkt planu; domyślnie `earliest_at = base_end_at`, `deadline_at = base_end_at + extra_budget_minutes`.
  - Along: `service_place_id` **wymagane** i z trasy planu (`place_ids` + `allowed_detour_place_ids`), `handover_place_id` domyślnie ostatni punkt trasy;
    domyślnie `earliest_at = max(now, start_at)`, `deadline_at` jak wyżej. Błędy pól: `400 VALIDATION` z kluczami `need.<pole>`.
- `dry_run: true` → `200 {preview: {fits, code, reason, start_at, end_at, extra_minutes, moved: false, option: Option|null}}`, **nic nie zapisuje**.
- Bez `dry_run` → `201 {assignment, need}`: nowa potrzeba (gdy `need`), fuzja i przypisanie `PARTIALLY_ACCEPTED` z
  `requester_decision: ACCEPTED`, `host_decision: PENDING`. Okno i `extra_minutes` liczy silnik na aktualnych rezerwacjach.
- Idempotencja: gdy aktor ma już aktywne przypisanie w tym planie, `200` i **to samo** przypisanie (bez nowej potrzeby).
- Błędy: `404` nieznany plan albo blokada, `409 OWN_PLAN`, `409 VERSION_CONFLICT`, `409 PLAN_EXPIRED` (po `accept_until`, zegar serwera),
  `409 NEED_RESERVED`, `409 NOT_FEASIBLE` z `details.code`, `400 VALIDATION` (oba albo żadne z `need_id`/`need`).

Przyjęcie prośby: zwykły `POST /api/assignments/{id}/accept` gospodarza. W transakcji silnik przelicza okno na aktualnych rezerwacjach:
- to samo okno → koszt krańcowy, ponowna walidacja i atomowa rezerwacja (`CONFIRMED` + `reservation`), jak dotąd;
- inne okno (np. ktoś wcześniej zajął 18:45) → `200`, przypisanie zostaje `PARTIALLY_ACCEPTED` z nowym `proposed_*`,
  `host_decision: ACCEPTED`, `requester_decision: PENDING`: potrzebujący musi zgodzić się na nowy termin (§7);
- już się nie mieści → `409` (`OVER_BUDGET`, `NEED_RESERVED` albo `VERSION_CONFLICT` z powodem z silnika), prośba zostaje bez zmian do decyzji.

### Asystent AI (`/api/ai/*`, PR #22)

Zasada: **AI proponuje, silnik weryfikuje.** Nic nie jest zapisywane, nic nie zmienia dopasowań. `source` mówi uczciwie, kto dał podpowiedź: `llm`, `rules` (fallback regułowy, także bez `ANTHROPIC_API_KEY`) albo `engine`. Bez klucza wszystkie endpointy działają (T13). Tekst wejściowy: 1–300 znaków.

| Metoda i ścieżka | `X-Demo-User` | Request | Odpowiedź |
|---|---|---|---|
| `POST /api/ai/need-draft` | tak | `{text}` | `{draft: {title, required_tags[], allowed_modes[], service_place_id\|null, handover_place_id\|null, earliest_at, deadline_at, service_minutes, max_cost_grosz}, filled_by: {pole: llm\|rules\|default}, source: llm\|rules, confirm_required: true}`. `draft` przechodzi walidację `POST /api/needs` bez zmian; użytkownik sprawdza pola i sam wysyła. Od PR #32 także `variants: [{draft, filled_by, source}]`: 1–3 różne propozycje (A/B/C), pierwsza = `draft`. UI pokazuje je pod polem tekstowym, użytkownik wybiera jedną albo odrzuca wszystkie; przy wyłączonym asystencie (ustawienia) UI w ogóle nie woła endpointu |
| `POST /api/ai/plan-hints` | tak | `{text, preset_id?, capability_tags[]}` | `{hints: [{tag, label, type, conditions, reason}], source, confirm_required: true}`: najwyżej 3 zdolności z katalogu, których plan jeszcze nie ma; do `capability_tags` trafiają dopiero po kliknięciu „Dodaj” |
| `GET /api/ai/plans/{id}/explanation?extra_budget_minutes=4` | tak (gospodarz) | parametr opcjonalny jak w `matches` | `{text, source: llm\|engine, estimated: true}`: wynik `matches` jednym zdaniem. Tekst LLM przechodzi walidator (tylko liczby z silnika, minuty jako szacunek, bez zakazanych twierdzeń), inaczej deterministyczny opis silnika |
| `GET /api/ai/plans/{id}/near-misses` | tak (gospodarz) | — | `{near_misses: [{need, missing_tags[], similar_tags[], reasons[]}], requires_agreement: true, counts_as_match: false}`: potrzeby w trybie planu, którym brakuje tylko tagu podobnego do oferowanego (tabela `RELATED` w `app/ai/near.py` albo wspólne słowo). **Nigdy** nie trafiają do `best`, `alternatives`, `rejected` ani rankingu |
| `GET /api/ai/habits` | tak | — | `{habits: [{kind: need\|plan, count, last_at, need\|null, plan: {title, action_tag, preset_id\|null}\|null}], window_days: 7}`: wpisy aktora powtórzone co najmniej 3 razy w ostatnich 7 dniach (potrzeby grupowane po tagach, plany po `action_tag`), najwyżej 2. `need` ma kształt jak w `GET /api/needs` i służy jako szablon formularza (nowe terminy liczy UI). Tylko własna historia, bez LLM i bez danych innych osób (PR #33) |
| `GET /api/ai/interest-fusions` | tak | — | `{interest_fusions: [{title, reason, interests: [host_tag, guest_tag], role: host\|guest, plan: Plan, need: Need, source: "table"}], requires_agreement: true}`: fuzje zainteresowań aktora (np. „Fotografia w naturze”) z jawnej tabeli par `app/ai/interests.py`, które `check_need` silnika uznaje za wykonalne. Nic nie tworzy: propozycja i zgoda obu stron idą zwykłym `POST /api/fusions` |
| `POST /api/ai/interest-pairs/suggest` | tak | `{interest_a, interest_b}` (1–40 znaków) | `{suggestion: {interests[], title, description, place_ids[]}, source: table\|llm\|rules, active, review_required}`: nazwa wspólnej aktywności dla dwóch zainteresowań. Znana para: `active: true`. Nowa para (LLM albo reguła): `active: false, review_required: true`, nic nie jest zapisywane ani używane w dopasowaniach; `place_ids` tylko z katalogu |

Błędy jak w reszcie API: `401` bez `X-Demo-User`, `400 VALIDATION` dla pustego lub za długiego tekstu, `403` dla nie-gospodarza, `404` dla nieznanego planu.

### Projekty (`/api/projects`, P1, §3.4)

Zakładka obok silnika: **bez delty, tras, TTL i rankingów**, nic tu nie zmienia dopasowań Fusion Engine. Wszystkie endpointy wymagają `X-Demo-User` (inaczej `401`).

| Metoda i ścieżka | Kto | Request | Odpowiedź |
|---|---|---|---|
| `GET /api/projects?category=cad\|programowanie\|elektronika` | każdy | filtr opcjonalny | `{projects: [ProjectView]}`, najnowsze pierwsze (`projects-list-kasia.json`) |
| `GET /api/projects/{id}` | każdy | — | `{project: ProjectView}` (`project-proj_prog_01-julia.json`) |
| `POST /api/projects` | każdy (zostaje autorem) | `{category, title, description, looking_for[], spots, weekly_hours, place_id}` | `201 {project}` (`project-created.json`) |
| `POST /api/projects/{id}/requests` | nie-autor | `{message, skills[]}` | `201 {request}` (`project-request-created.json`); ponowne kliknięcie przy aktywnym zgłoszeniu: `200` i **to samo** zgłoszenie, bez zmiany treści |
| `POST /api/project-requests/{id}/withdraw` | osoba zgłaszająca | — | `{request}` `WITHDRAWN`; tylko z `PENDING` (inaczej `409 NOT_PENDING`), drugi raz bez zmian |
| `POST /api/project-requests/{id}/accept` | autor | — | `{request}` `ACCEPTED` (`project-request-accepted.json`); ponad `spots` → `409 PROJECT_FULL` |
| `POST /api/project-requests/{id}/decline` | autor | — | `{request}` `DECLINED`; ta sama decyzja drugi raz bez zmian, inna → `409 NOT_PENDING` |

**Obiekty**

- `Project`: `id, owner {id, display_name}, category, title, description, looking_for[], spots, weekly_hours, weekly_hours_estimated: true, place_id, place (jak w GET /api/places), members [{id, display_name}], status, created_at`.
  `status`: `OPEN` → `FULL` (liczba przyjętych ≥ `spots`, wyliczane, nie zapisywane) | `CLOSED` (zarezerwowane, brak endpointu w P1).
- `JoinRequest`: `id, project_id, user {id, display_name}, message, skills[], status (PENDING|ACCEPTED|DECLINED|WITHDRAWN), created_at, decided_at|null`.
- `ProjectView`: `{project, my_request, requests}`. `my_request`: ostatnie niewycofane zgłoszenie aktora (`null` dla autora). `requests`: niewycofane zgłoszenia, **tylko dla autora**, innym zawsze `[]`.

**Walidacja** (`400 VALIDATION`, `details.fields`): `title` 1–120 znaków, `description` do 1000, `looking_for` 1–8 pozycji po 60 znaków (duplikaty i puste usuwane), `spots` 1–10, `weekly_hours` 1–40 (szacunek autora, nie pomiar), `place_id` z publicznych punktów kampusu, `category` z trzech wartości. Zgłoszenie: `skills` niepuste i tylko z `looking_for` projektu, `message` do 300 znaków i **bez e-maila i numeru telefonu** (kontakt przez punkt spotkań po przyjęciu).

**Dla frontendu:** pola są w snake_case jak w całym API (`owner.id` zamiast `ownerId`, `looking_for`, `weekly_hours`, `place_id`, `user.display_name` w zgłoszeniu). Kształt zgadza się z mapperami `mapProjectView`/`mapProject`/`mapJoinRequest` z PR #45. `owner` i `user` mają na razie tylko `id` i `display_name` (`affiliation` to osobna propozycja z #45).

### Odpowiedź `matches` (najważniejsza dla Radaru)

```json
{
  "plan_id": "along_01",
  "mode": "ALONG",
  "extra_budget_minutes": 8,
  "preview": false,
  "accept_until": "2026-12-06T10:15:00+01:00",
  "best": { "need_ids": ["battery_01", "handover_01", "print_01"], "baseline_minutes": 18, "proposed_minutes": 24, "delta_minutes": 6, "estimated": true, "steps": [ … ], "explanation": "…" },
  "alternatives": [ /* opcje indywidualne, po jednej potrzebie */ ],
  "rejected": [ { "need": { … }, "code": "PLACE_NOT_ALLOWED", "reason": "…" } ],
  "searched": { "candidates": 3, "subsets": 7 }
}
```

- `best: null` = brak wykonalnej paczki (UI pokazuje stan oczekiwania, bez sztucznego matcha).
- `searched` mówi, ile przeszukano: nie deklarujemy globalnego optimum (§4.3).
- `alternatives` = każda potrzeba wykonalna osobno (także te z `best`).
- `rejected` = (1) potrzeby, które same są wykonalne (są w `alternatives`), ale nie mieszczą się w `best` razem z pozostałymi, z kodem mówiącym dlaczego (np. `OVER_BUDGET` przy limicie 4); potem (2) potrzeby niewykonalne nawet osobno (np. `PLACE_NOT_ALLOWED`).
- Ranking paczek: więcej różnych potrzeb → niższa delta → najbliższy deadline → stabilne ID.

### `POST /api/plans`: zasady pól

- `base_end_at`, czyli do której gospodarz robi swoje:
  - **Together: wymagane**, po `start_at`, najwyżej 12 godz. później. Bez niego `400 VALIDATION` z `details.base_end_at = "Podaj, do której robisz swoje."`. Kolejne osoby dołączają sekwencyjnie od tej chwili (§4.2).
  - **Along: pomijane**, koniec trasy bazowej liczy serwer z grafu kampusu (`start_at` + suma krawędzi trasy).
- `allowed_detour_place_ids[]` (opcjonalne, domyślnie `[]`): dodatkowe publiczne punkty, przez które gospodarz zgadza się zboczyć.
- `capability_tags[]`: co najmniej jeden tag z katalogu zdolności presetów (`GET /api/presets`, `capabilities[].tag`), także przy planie bez presetu (`preset_id` pominięte). Pusta lista albo nieznany tag: `400` przy polu `capability_tags`.
- `extra_budget_minutes`: 0–60. Gdy `preset_id` jest podane, jego `mode` musi się zgadzać z `mode` planu.

### Mapa kampusu (`GET /api/map`)

Źródło: obrysy budynków i wejścia narysowane przez Igora, skala, nazwy i adresy budynków dopasowane do OpenStreetMap
(© OpenStreetMap contributors, ODbL), trasy liczone offline A* wokół budynków (`backend/scripts/campus_map.py`).
Punkty to wejścia z mapy Igora albo obiekty z OSM (sklep, paczkomat). Obrys B22 z boardu to dziś parking, więc nie jest budynkiem.

```json
{
  "source": {"buildings": "…", "calibration": "…", "places": "…", "heights": "…", "routes": "…", "estimate": "…"},
  "units": "m", "y_axis": "down", "width": 1232.8, "height": 1133.4, "walk_m_per_min": 80,
  "georef": {"origin_lat": 50.29, "origin_lon": 18.676, "offset_m": [-276.6, -572.2], "m_per_deg_lat": 110540, "m_per_deg_lon": 71122.6},
  "excluded": [{"id": "B22", "reason": "Na miejscu jest parking, budynku nie ma; da się tamtędy przejść."}],
  "buildings": [{"id": "B27", "name": "Wydział Automatyki, Elektroniki i Informatyki", "address": "ul. Akademicka 16",
                 "height_m": 23.1, "max_height_m": 36.5, "height_source": "gugik",
                 "parts": [{"polygon": [[x, y], …], "height_m": 36.5}, …],
                 "polygon": [[x, y], …], "holes": [[[x, y], …]],
                 "entrances": [{"id": "B27-E1", "point": [x, y], "door": [[x, y], [x, y]], "courtyard": false}]}],
  "places": [{"id": "ksero", "label": "Ksero na parterze AEiI", "description": "Punkt ksero Dokument Serwis na parterze …",
              "building_id": "B27", "entrance_id": "B27-E1", "osm_node": null, "point": [x, y], "x": 33.1, "y": 57.2},
             {"id": "sklep", "label": "Żabka przy Mrowisku", "description": "…", "building_id": null, "entrance_id": null,
              "osm_node": 11345970770, "point": [x, y], "x": 25.4, "y": 87.7}],
  "routes": [{"from_place_id": "akademik", "to_place_id": "sklep", "meters": 172, "travel_minutes": 2, "path": [[x, y], …]}]
}
```

- Współrzędne w metrach, `(0, 0)` w lewym górnym rogu mapy, oś y w dół: wprost jako `viewBox="0 0 width height"` w SVG.
- `buildings[].polygon` to przeszkody: trasa nigdy nie przechodzi przez budynek. `holes` to dziedziniec (B21), wejścia z `courtyard: true` prowadzą na niego tylko przez budynek. `name`/`address: null` = brak pewnych danych.
- Wysokości (pod widok 3D) z modeli 3D budynków GUGiK (LoD1, © GUGiK): `parts` to bryły budynku, każda z własnym obrysem
  podstawy i wysokością `dach - grunt` w metrach (wyciągasz każdą bryłę osobno, np. wieża AEiI 36,5 m nad niższymi skrzydłami).
  `height_m` to jedna wysokość do prostego wyciągnięcia całego `polygon` (średnia ważona powierzchnią brył), `max_height_m` najwyższa bryła.
  `height_source`: `gugik` (bryły w obrysie), `gugik_nearest` (obrys z boardu przesunięty, najbliższa bryła do 20 m) albo `null`:
  brak danych, wtedy `height_m`/`max_height_m` są `null`, a `parts` puste (pokaż płasko albo jako „brak danych”, bez zgadywania).
- `places[].point` w metrach, `x`/`y` to ten sam punkt w siatce 0–100 co w `GET /api/places` (proporcje zachowane).
  Punkt z `building_id` stoi przed wejściem `entrance_id`; punkt z `osm_node` to obiekt z OpenStreetMap (wtedy `building_id: null`).
  Ksero i hol AEiI mają ten sam punkt wejścia (ksero jest na parterze tego budynku), krawędź między nimi to 1 min.
- `routes` są dla każdej pary punktów, w jedną stronę (droga powrotna to `path` od końca). `travel_minutes = max(1, round(meters / 80))` to dokładnie krawędzie grafu, po których liczy silnik.
- Trasa planu Along w UI: kolejne odcinki `routes` między przystankami z `steps[]`. Minuty to szacunek (marsz 80 m/min, bez świateł i schodów).

### Rezerwacja (`reservation` w odpowiedzi na `accept`)

`id, plan_id, need_id, assignment_id, start_at, end_at, extra_minutes, cost_grosz, status`. `status`: `CONFIRMED` (aktywna) albo `RELEASED` (zwolniona po anulowaniu).

## Prywatność w odpowiedziach

- `GET /api/follow-ups` przy zgodzie tylko jednej strony zwraca **dokładnie** to samo co przy braku zgody (`follow-ups-one-sided.json`). Zgoda drugiej osoby nigdy nie jest zwracana (T12).
- Odmowa nie jest pokazywana drugiej stronie jako ocena; `host_decision`/`requester_decision` widzą tylko strony przypisania.
- Blokady wykluczają dopasowania (T13), bez ujawniania, kto zablokował.
- Projekty: zgłoszenia widzą tylko autor i osoba zgłaszająca; dla innych cudze zgłoszenie to `404`. Odmowy nie widać w liście projektów ani w `members` (brak publicznych list „kto odmówił”).

## Scenariusze w fixtures (§9)

- **A (Along):** `T = 2026-12-06T10:00+01:00`. Trasa DS Strzecha → Żabka przy Mrowisku → Ksero (AEiI) → hol AEiI (2 + 5 + 1 = 8 min pieszo z mapy kampusu), start T+15, limit 8.
  Budżet 8: 3 potrzeby, +6 min, 14 min, koniec T+29. Budżet 4: 2 potrzeby (`battery_01`, `handover_01`, remis rozstrzyga stabilne ID), +4 min.
  Kasia (`parcel_01`): `PLACE_NOT_ALLOWED`.
- **B (Together):** szycie Oli 18:00–18:45, limit 15 (do 19:00), max 2. Julia 10 min od 18:45, Adam 5 min od 18:55.
  Limit 15: obie potrzeby, sekwencyjnie 18:45–18:55 i 18:55–19:00. Limit 10: tylko Julia, Adam `TIME_WINDOW`.
- **Po drodze (Okienka):** Kasia `along_zabka_01`: DS Strzecha → Żabka → hol AEiI, start T+30, dołączanie do T+30, limit +6 min, zakupy do 30 zł (`max_cost_grosz: 3000`).
  Michał (`buy_01`, baterie AA) dostaje sugestię +3 min; u Tomka ta sama potrzeba nie pasuje (Tomek tylko odbiera opłacone rzeczy).
- **Razem (Okienka):** Julia i Adam sami proszą o szycie u Oli: osobno Adam +15 (Ola czekałaby od 18:45), po przyjęciu Julii jego koszt krańcowy to +5.
- **Role Switch:** po `COMPLETED` Julia–Ola i obustronnej zgodzie: gotowanie Julii (następny dzień 13:00) + potrzeba Oli „nauczyć się taniego posiłku”, `roles_swapped: true`.

## Ustalenia (dawne otwarte pytania)

1. Klient HTTP frontendu mapuje `snake_case` → `camelCase` w jednym miejscu (`frontend/src/api/httpApi.ts`). API zostaje w `snake_case`.
2. `GET /api/me/home` zostaje: jedno zapytanie dla ekranu Start (backend 2.6).
3. Limit zmienia się przy `POST /api/fusions` (`extra_budget_minutes`); zmiana limitu podbija `version` planu. Serwer i tak waliduje cały plan.
4. `POST /api/demo/reset` działa tylko przy `STYK_DEMO_MODE=1`.
5. `created_at` planu Together w seedzie to `T` (moment resetu), więc `accept_until` liczy się od resetu, nie z wartości w fixture.
