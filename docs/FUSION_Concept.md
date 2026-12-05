# FUSION — Share what you already do

**Specyfikacja produktowo-techniczna dla zespołu hackathonowego i agenta AI**  
Wersja 1.1 | 5 grudnia 2026 (1.1: zakładka Projekty, §3.4) | język produktu: PL | nazwa robocza: FUSION (ewolucja STYK)

> To, co dla Ciebie jest codziennością, dla kogoś innego może być rozwiązaniem problemu.

## 0. Kontrakt dla agenta implementującego

Ten dokument jest propozycją produktu, nie opisem istniejącej aplikacji. Łączy koncepcję Fusion (pomoc po drodze, kampus, TTL, clustering) z koncepcją STYK (współużytkowanie sprzętu, przekazywanie umiejętności, minimalny dodatkowy wysiłek, relacje). Zastępuje wcześniejszy kierunek Social Crafting Engine / Missing Piece. XML jest równoległą, maszynową reprezentacją tego samego briefu; nie jest plikiem konfiguracyjnym konkretnego frameworka.

- P0 = konieczne do działającego demo; P1 = dopracowanie po P0; P2 = przyszłość. Nie implementuj P2 kosztem P0.
- Dwa główne featury to Fusion Engine (dwa tryby jednego mechanizmu: Along i Together) oraz Role Switch. Clustering, TTL, budżet dodatkowego czasu i mapa wspierają Fusion Engine, nie są odrębnymi produktami.
- Nie buduj kolejnego marketplace'u, aplikacji randkowej, kuriera na żądanie ani banku czasu. Nie wymuszaj spotkań, wymiany jeden za jeden ani spłacania przysług. Wyjątek z decyzji zespołu (wersja 1.1): zakładka Projekty do szukania ludzi do projektów technicznych (§3.4), na tych samych zasadach zgody.
- Dopasowania, trasy, koszty, statusy, limity i liczniki mają wynikać z danych i rzeczywistego kodu. Dane seed oznacz jako fikcyjne. Nie udawaj integracji z bankiem, geolokalizacji na żywo, wysłania powiadomienia ani weryfikacji uczelni.
- Zachowaj prosty stack i dobierz go do istniejącego repozytorium. Najpierw działający silnik, testy i przepływ end-to-end, następnie polish.
- Nie twierdź, że produkt jest pierwszy na świecie, że powstała przyjaźń, ani że oszczędzono konkretną ilość CO2 bez danych. AI generatywna opcjonalna; logika wykonalności deterministyczna.

## 1. Zadanie i ograniczenia hackathonu

Hasło: **„Nie marnuj — podaj dalej”**. Aplikacja ma pomagać wykorzystywać rzeczy, umiejętności lub czas, a jej główną funkcją ma być szybkie i wygodne łączenie osób potrzebujących z osobami mogącymi coś zaoferować. Oryginalność, użyteczność, analiza konkurencji i przewidywanie ryzyk są wymagane. W 24 h należy stworzyć działającą aplikację, którą trzeba pokazać jury. Według dostarczonych zasad: publiczne repozytorium i prezentacja do 6 grudnia 2026, 11:15; prezentacje od 11:45, 7 minut na zespół. Strefa Europe/Warsaw. Link przekazany przez organizatorów: https://forms.gle/yT5SiiWWW2245WUn6 . Zasady dopuszczają dowolne narzędzia, ale zakazują pomocy osób trzecich poza mentorami; w razie wątpliwości zespół powinien potwierdzić z organizatorem dopuszczalny zakres użycia AI. Brief nie zastępuje regulaminu.

| Kryterium | Punkty | Odpowiedź FUSION |
|---|---:|---|
| Tematyka | 10 | Współdzielenie już wykonywanych czynności, sprzętu, czasu i wiedzy |
| Główna funkcja | 10 | Automatyczny matching potrzeb do istniejących planów |
| Technologia | 10 | Ograniczenia czasowo-przestrzenne, optymalizacja grupy potrzeb, rezerwacje |
| UI design system | 10 | Spójny motyw fuzji, czytelne karty i mapa |
| UX | 15 | Szybkie presety, potrzeby pasywne, uzasadnione wyniki, jasna akceptacja |
| Dostępność | 5 | Kontrast, klawiatura, focus, tekstowe statusy, alternatywa mapy |
| Innowacyjność | 15 | Wspólny model Along/Together, koszt przyrostowy, Role Switch |
| Rozwój i sprzedaż | 15 | Pilotaż w akademiku, licencje instytucjonalne jako hipoteza |
| Prezentacja | 10 | Działające demo dwóch trybów i kolejnego spotkania |

## 2. Problem, teza i grupa docelowa

**Problem:** wiele osób w bliskim otoczeniu niezależnie wykonuje podobne czynności, kupuje podobne rzeczy albo potrzebuje umiejętności dostępnych tuż obok. Ogłoszenia wymagają ręcznego pytania, a pomoc bywa postrzegana jako dodatkowe zobowiązanie. Dla studentów rozpoczynających samodzielne życie dochodzi potrzeba naturalnych kontaktów społecznych.

**Teza:** nie trzeba mieć wolnej godziny ani nieużywanego przedmiotu, by się podzielić. Istniejąca czynność może mieć niewykorzystaną zdolność zaspokojenia kolejnej potrzeby. Aplikacja ujawnia tę „ukrytą dostępność” i minimalizuje koszt dołączenia do planu. Pomoc jest powodem do kontaktu; relacja jest możliwością, nie gwarancją.

**Pierwotna grupa:** mieszkańcy akademików jednego kampusu technicznego (pilotaż: kampus Politechniki Śląskiej w Gliwicach), zwłaszcza pierwszoroczni uczący się samodzielności. Pomagający to również starsze roczniki, ale role nie są przypisane do wieku ani statusu. W MVP ograniczyć społeczność do jednego kampusu, kilku publicznych punktów i kilku kategorii. To hipoteza rozwiązująca cold start, a nie dowód, że popyt już istnieje.

**Jednostka produktu:** okno współdzielenia istniejącego planu (Plan/Fusion Window), z miejscem, czasem, zasobem, dopuszczalnym dodatkowym wysiłkiem i trybem pomocy. Użytkownik może tylko potrzebować pomocy; niczego nie musi oferować w zamian.

## 3. Jedno doświadczenie produktowe, dwa tryby

Na starcie są dwa wezwania: **„Co i tak robisz?”** i **„Czego potrzebujesz?”**. Nie pokazuj feedu profili. Użytkownik może ustawić obie rzeczy, ale nie musi.

### 3.1 Fusion Along — pomogę Ci po drodze

Użytkownik deklaruje istniejące wyjście, np. „Idę na ksero za 15 min”, trasę lub miejsca po drodze, czas wyjścia, granicę dodatkowych minut, możliwości i ewentualny limit kosztu/capacity. Silnik znajduje zgodne potrzeby: odebranie zamówionego wydruku, zakup drobnego przedmiotu w zaakceptowanym sklepie, przekazanie przedmiotu w publicznym punkcie. Można dobrać kilka potrzeb do jednej trasy (clustering). Każda wymaga obustronnej akceptacji. Nie dodawaj przystanku bez sprawdzenia czasu i zgody. Użytkownik nie jest kurierem na żądanie i nie musi realizować żadnego dopasowania.

Wybór „Razem w drodze” umożliwia opcjonalne wspólne dojście, np. do ksera; wymaga zgody, zgodnego czasu, a spotkanie nie jest obowiązkowe. Zakupy i zwroty tylko w jawnie ustalonych warunkach. Nie przyjmować kodów odbioru, danych płatniczych, dokumentów poufnych ani haseł.

### 3.2 Fusion Together — użyjmy tego razem

Użytkownik deklaruje istniejącą czynność stacjonarną: „O 18:00 przerabiam ubrania”. Udostępnia konkretny sprzęt, umiejętność, miejsce publiczne i limit dodatkowego czasu. Osoba potrzebująca wpisuje rezultat (np. „Chcę naprawić spodnie”), nie musi znać nazwy narzędzia. Silnik dopasowuje rezultat do aktywności, sprzętu i umiejętności oraz proponuje wspólny termin. Przedmiot pozostaje pod kontrolą właściciela; wspólne korzystanie i nauka są możliwe, nie obowiązkowe. Nie każde zadanie wymaga umiejętności gospodarza: może wystarczyć bezpieczny dostęp do rzeczy i obecność właściciela.

Przykłady: maszyna do szycia + naprawa odzieży; gotowanie własnego obiadu + nauka podstaw; lutowanie własnego bezpiecznego niskonapięciowego projektu + pokaz podstaw (tylko przy odpowiednich kompetencjach i warunkach). W MVP ograniczyć do prostych, niskiego ryzyka kategorii. Użytkownik potwierdza zasady bezpiecznego użycia i materiały; nie obiecujemy naprawy ani nauki bez faktycznego wykonania.

### 3.3 Co jest wspólne?

Plan -> dopasowane potrzeby -> propozycja fuzji -> obustronna zgoda -> rezerwacja czasu/zasobów -> wykonanie -> dobrowolny kolejny kontakt. Along optymalizuje trasę i drobne przysługi; Together optymalizuje okno dostępu do przedmiotu i/lub umiejętności. Używają jednej bazy, modelu ograniczeń i tego samego cyklu akceptacji. Nie wymuszaj trasy na planie stacjonarnym ani spotkania osobistego przy każdej przysłudze.

### 3.4 Projekty — szukam ludzi do projektu (P1, decyzja zespołu z 5.12.2026)

Osobna zakładka, w której student opisuje projekt techniczny i pisze, jakich umiejętności szuka. Kategorie na start: CAD i druk 3D, programowanie, elektronika. Projekt ma tytuł, opis, listę szukanych umiejętności, liczbę miejsc, szacowany czas w tygodniu (szacunek autora, nie pomiar) i publiczny punkt spotkań.

Inna osoba zgłasza się, zaznaczając, co może wnieść, i opcjonalnie dopisując krótką wiadomość (bez danych kontaktowych). Zgłoszenie widzi tylko autor i osoba zgłaszająca. Autor decyduje przy każdym zgłoszeniu osobno: „Przyjmuję” albo „Nie tym razem”. Odmowa nie ma konsekwencji, zgłoszenie można wycofać, a ponowne kliknięcie nie tworzy duplikatu. Po przyjęciu obie strony widzą, że osoba jest w projekcie, i publiczny punkt spotkań. Komplet miejsc zamyka zgłoszenia.

To nie jest silnik dopasowań: projekty nie liczą delty, tras ani TTL i nie wpływają na Fusion Engine. Bez rankingów, ocen i publicznych list „kto odmówił”. Zadania, role, czat i współpraca wielostronna w projektach zostają w P2.

## 4. Feature 1 (P0) — Fusion Engine

### 4.1 Szybkie deklarowanie i pasywne potrzeby

Presety czynności: Ksero, Zakupy, Do wydziału, Szycie, Gotowanie, Nauka. Preset podpowiada tagi, typ pomocy i publiczny punkt; użytkownik potwierdza czas, zasób, warunki i dodatkowy limit. Cel UX: publikacja powtarzalnego planu w kilka sekund, bez deklarowania tego czasu jako wyniku testów. Pierwsze ustawienie może trwać dłużej.

Potrzeba: opis rezultatu, kategoria/tagi, preferowany tryb (Along/Together/oba), miejsce lub strefa, najwcześniejszy czas, deadline, szacowany czas obsługi, ilość, ewentualne koszty, aktywność. Można ją zostawić pasywnie; po dodaniu pasującego planu system przelicza wyniki i tworzy widoczną w aplikacji sugestię (powiadomienia push P2). Brak wyniku = czytelny stan oczekiwania, nie sztuczny match.

### 4.2 Minimalny dodatkowy wysiłek (Delta)

Każda fuzja ma wyjaśnialny koszt przyrostowy, np. „+4 min do trasy”, „+10 min wspólnego korzystania”, „0 dodatkowych przystanków”. Budżet ustawiany przez gospodarza to twardy limit. Szacowane minuty nie są rzeczywistym zaoszczędzonym czasem i trzeba je jawnie oznaczać. Nie zliczaj pełnego czasu bazowego jako kosztu dodatkowego, ale też nie uznawaj automatycznie równoczesnej pomocy za bezkosztową.

Along: delta = czas trasy z zaakceptowanymi przystankami − czas trasy bazowej + dodatkowy czas obsługi/punktów przekazania nieujęty w modelu trasy. Uwzględnij każdy przystanek, kolejność, planowany start, terminy po drodze i finalne przekazanie. Wspólny przystanek licz raz, osobne czynności w nim osobno. Nie doliczaj dwukrotnie tej samej obsługi. Delta >= 0. Together: przyrost czasu = suma deklarowanych minut dodatkowego użycia/obsługi + ewentualny koszt zmiany organizacji. MVP umawia kolejne osoby sekwencyjnie w dodatkowym oknie po bazowej aktywności, bez założenia równoległego użycia jednego sprzętu. Łączny czas udziału, a nie tylko rozpoczęcie, musi pasować do dostępności obu stron. Jeżeli potrzebne przygotowanie lub materiały nie są zapewnione, brak dopasowania albo jawne „wymaga uzgodnienia”, bez wykonalnej propozycji.

### 4.3 Clustering i optymalizacja

Dla planu znajdź kandydatów spełniających twarde ograniczenia. Szukaj wykonalnych podzbiorów potrzeb i harmonogramów. Cel MVP: maksymalna liczba różnych zaspokojonych potrzeb; przy remisie najniższa delta, następnie najbliższy deadline, następnie stabilny ID. W MVP ograniczyć pulę np. do 8 kandydatów, przeliczyć podzbiory (maks. 256); Along może używać uporządkowanych punktów bazowych i dopuszczalnych wstawek z małego grafu kampusu, Together prostego harmonogramu sekwencyjnego. Nie deklaruj globalnego optimum poza przeszukaną pulą. Nie traktuj jednej osoby jako wielu nowych kontaktów. Nie maksymalizuj liczby osób kosztem ich bezpieczeństwa ani zgody.

Później: kontrola sprawiedliwości (długo oczekujące i kosztowniejsze potrzeby), lepszy routing, ograniczenia ilościowe, alternatywne terminy. W MVP pokazuj również indywidualne zgodne opcje, nie tylko najlepszą paczkę. Gospodarz wybiera lub odrzuca konkretne potrzeby; system przelicza koszty przy zmianie wyboru.

### 4.4 Twarde ograniczenia

1. Ta sama społeczność, różne osoby, aktywne rekordy, zgodny tryb i tagi; brak blokady między uczestnikami.
2. Zgodne miejsce/trasa, wymagany sprzęt/umiejętności, ilość/capacity, materiały i dopuszczony rodzaj czynności.
3. Termin wykonania i przekazania mieści się w oknie potrzeby, dostępności i granicach planu; brak kolizji z potwierdzonymi zobowiązaniami.
4. Łączny koszt przyrostowy <= budżet dodatkowego czasu; łączny deklarowany koszt zakupów <= limit gospodarza, każdy zakup <= limit potrzebującego; brak wymogu wyłożenia środków (można odrzucić).
5. Plan nie wygasł, potrzeba nie została już zarezerwowana; akceptacja wymaga zgody obu stron na aktualną wersję propozycji.
6. Udostępnienie sprzętu, dodatkowy przystanek, miejsce spotkania i warunki bezpieczeństwa muszą być jawnie dopuszczone.

### 4.5 TTL i aktualizacja

Dla spontanicznego wyjścia `accept_until = min(created_at + ttl_minutes, departure_at)`; domyślnie TTL 15 min, do edycji przed publikacją. Dla zaplanowanego Together analogicznie, ale dłuższy TTL lub ręcznie ustawiony termin akceptacji przed startem. TTL dotyczy dołączania, nie wykonania. Po upływie terminu blokuj nowe akceptacje i zwalniaj niepotwierdzone propozycje, ale nie anuluj potwierdzonych spotkań. Akceptacja na serwerze sprawdza aktualny czas; licznik na froncie to tylko wizualizacja. Potrzeba może pozostać aktywna do własnego deadline i dostać inne propozycje. Zmiana planu, potrzeby lub dostępności unieważnia niepotwierdzone, niezgodne sugestie; potwierdzona rezerwacja wymaga jawnego anulowania lub uzgodnionej zmiany.

## 5. Feature 2 (P0) — Role Switch / Kolejna fuzja

Po zakończeniu fuzji obie osoby mogą prywatnie wybrać „Chętnie spotkam się ponownie”. W MVP tylko przy obustronnym opt-in silnik sprawdza, czy ich aktualne plany i potrzeby dają kolejną zgodną okazję. Preferuje odwrócenie ról (dotychczas potrzebujący jest gospodarzem nowej czynności, dotychczas pomagający zgłasza potrzebę), ale nie wymusza symetrii ani kolejnego spotkania. Może również zasugerować zwykłą kolejną zgodną fuzję. Stosuje te same ograniczenia co Fusion Engine, nie bypassuje budżetu, prywatności ani czasu. Nie ujawnia jednostronnej chęci ponownego kontaktu. Brak opt-in lub brak dopasowania = brak sugestii; pomoc pozostaje dostępna niezależnie od tego wyboru. Użytkownik może wycofać zgodę.

Przykład: Ola pomaga Julii naprawić spodnie podczas własnego szycia. Po obustronnym potwierdzeniu wykonania i chęci kolejnego kontaktu Julia publikuje plan gotowania, a Ola zgłasza potrzebę nauki przygotowania taniego posiłku. Silnik proponuje kolejny Together z odwróconymi rolami. To kolejna okazja do kontaktu, a nie dowód przyjaźni.

„Podaj dalej” może również oznaczać pomoc trzeciej osobie; w przyszłości opcjonalna historia przekazywania umiejętności (tylko fakty potwierdzone przez uczestników). Nie wprowadzaj długu społecznego. Karma z propozycji kolegi zostaje P2 jako hipoteza: ewentualnie prywatne podziękowania i rzetelność realizacji; nie uzależniaj dostępu do pomocy od wcześniejszej aktywności. Nie przyznawaj priorytetu potrzebom osób, które miały więcej zasobów do oddania.

## 6. Model danych i stany

| Encja | Minimalne pola |
|---|---|
| User | id, display_name, community_id, verification_status, active |
| Place | id, community_id, label, public_zone, x/y lub lat/lon opcjonalnie |
| Availability | id, user_id, start_at, end_at, place_id (optional) |
| Edge | from_place_id, to_place_id, travel_minutes, active; dane przykładowe lub źródło routingu |
| Plan | id, host_id, community_id, mode, action_tag, title, created_at, start_at, base_end_at, accept_until, extra_budget_minutes, max_requests, max_cost_grosz, allowed_detour_place_ids, status, version |
| PlanStop | plan_id, place_id, order_index, base_service_minutes; dla Along |
| Capability | plan_id, tag, type (TASK/ITEM/SKILL), quantity, conditions |
| Need | id, requester_id, community_id, title, required_tags, allowed_modes, service_place_id, handover_place_id, earliest_at, deadline_at, service_minutes, quantity, estimated_cost_grosz, max_cost_grosz, status, version |
| Fusion | id, plan_id, plan_version, delta_minutes, proposed_schedule, status, created_at |
| Assignment | id, fusion_id, need_id, need_version, host_decision, requester_decision, status, proposed_start_at, proposed_end_at, estimated_cost_grosz |
| Reservation | id, plan_id, need_id, assignment_id, start_at, end_at, extra_minutes, cost_grosz, status |
| Completion | assignment_id, host_confirmed_at, requester_confirmed_at |
| FollowUpConsent | user_id, other_user_id, completed_assignment_id, opt_in, updated_at |
| Block | blocker_id, blocked_id |

Wszystkie daty zapisuj jako ISO 8601 ze strefą lub UTC; pieniądze w całkowitych groszach; minuty nieujemne. `Plan.mode`: ALONG lub TOGETHER; `Need.allowed_modes`: jedna lub obie wartości. Plan stacjonarny ma jeden publiczny punkt. Dla prostego MVP jeden host nie publikuje nakładających się aktywnych planów (albo silnik wykrywa kolizje). Potwierdzone rezerwacje są atomowe; ten sam `need_id` nie może mieć dwóch aktywnych potwierdzonych przypisań. Budżet i rezerwacje są weryfikowane dla całego planu, nie osobno dla każdej paczki.

- Plan: OPEN -> CLOSED_TO_JOIN -> COMPLETED; alternatywnie CANCELLED. Zamknięcie dołączania przez TTL nie kończy realizacji.
- Need: OPEN -> RESERVED -> COMPLETED; alternatywnie CANCELLED/EXPIRED. Anulowanie rezerwacji wraca do OPEN, jeśli deadline nie upłynął.
- Assignment: PROPOSED -> PARTIALLY_ACCEPTED -> CONFIRMED -> COMPLETED; alternatywnie DECLINED/CANCELLED/EXPIRED. Potwierdzenie wykonania wymaga obu stron; jednostronne potwierdzenie jest tylko oczekujące. Fuzja to paczka sugestii; każdy assignment ma osobny cykl akceptacji. Status fuzji jest agregatem, a nie źródłem prawdy o rezerwacji.

## 7. Algorytm i API

```text
on_plan_or_need_change(event, now):
    find affected OPEN plans and OPEN needs in community
    for each plan with now < accept_until:
        candidates = filter(mode, tags, place, time, permissions, availability)
        candidates = prioritize_deterministically_and_cap(candidates, 8)
        feasible = []
        for subset in subsets(candidates):
            schedule = find_feasible_schedule(plan, subset, confirmed_reservations)
            if schedule and hard_constraints_pass(schedule):
                feasible.append(schedule)
        rank by (-distinct_needs, delta_minutes, earliest_deadline, stable_id)
        return best suggestion + compatible individual alternatives + explanations

on_accept(assignment, user, now):
    transaction:
        verify actor, versions, consent, deadline, TTL and no blocks
        record acceptance; if both accepted:
            revalidate exact agreed schedule with all current reservations
            if conflict: invalidate proposal, request new agreement
            else: atomically reserve need, time and budget; mark CONFIRMED

on_complete(assignment, user):
    record user's confirmation; both -> COMPLETED
    offer private follow-up opt-in independently to both
    if mutual opt-in: reuse matching engine for compatible later plan/need
```

Pseudokod jest opisem intencji, nie gotową biblioteką. Przy zmianie paczki po częściowej akceptacji nie przesuwaj wcześniej uzgodnionych terminów bez ponownej zgody. Zabezpiecz idempotencję, transakcje i uprawnienia. Model grafu kampusu w MVP może być fikcyjny, opisany jako schemat; wyliczaj czasy np. Dijkstrą i sumą czasów obsługi. Nie przedstawiaj linii prostej jako realnej trasy. Jeśli korzystasz z rzeczywistych danych mapowych, podaj źródło i atrybucję. Nie uzależniaj demo od klucza API.

| API (propozycja) | Cel |
|---|---|
| GET /places, GET /presets | Publiczne punkty i gotowe czynności |
| POST /plans, PATCH /plans/{id} | Publikacja i zmiana istniejącego planu |
| POST /needs, PATCH /needs/{id} | Zgłoszenie i aktualizacja potrzeby |
| GET /plans/{id}/matches | Najlepsza paczka, alternatywy, delta, trasa i uzasadnienia |
| GET /needs/{id}/matches | Pasujące plany dla osoby potrzebującej |
| POST /fusions | Gospodarz wybiera propozycję do akceptacji |
| POST /assignments/{id}/accept /decline /cancel | Zgody, rezygnacja i rezerwacja |
| POST /assignments/{id}/complete | Potwierdzenie wykonania |
| POST /assignments/{id}/follow-up | Prywatna zgoda na kolejny kontakt |
| GET /follow-ups | Wyłącznie obustronnie dozwolone, wykonalne sugestie |

Przykładowy wynik API (fikcyjne dane, nie istniejący endpoint):

```json
{
  "plan_id": "along_01",
  "mode": "ALONG",
  "baseline_minutes": 18,
  "proposed_minutes": 24,
  "delta_minutes": 6,
  "extra_budget_minutes": 8,
  "matched_need_ids": ["print_01", "battery_01", "handover_01"],
  "estimated": true,
  "status": "PROPOSED",
  "explanation": "Wszystkie punkty są na deklarowanej trasie; dodatkowy czas obsługi i przekazania to 6 min."
}
```

## 8. UX i design system

P0: pięć głównych widoków, mobile-first:

| Ekran | Zawartość |
|---|---|
| Start | „Co i tak robisz?” / „Czego potrzebujesz?”, aktywne dopasowania, szybkie presety |
| Dodawanie planu/potrzeby | Typ Along/Together, czas i miejsce, budżet delta, warunki, potwierdzenie |
| Fusion Radar | Dopasowania z wyjaśnieniami, optymalna paczka i alternatywy, licznik TTL, porównanie trasy lub okno czasu |
| Szczegóły fuzji | Kto, co, gdzie, kiedy, dodatkowy czas i warunki; akceptacja, odmowa, anulowanie, potwierdzenie |
| Kolejna fuzja | Prywatna zgoda i sugestia Role Switch tylko przy wzajemności |
| Projekty (P1) | Lista projektów z filtrem kategorii, szczegóły ze zgłoszeniem lub decyzją autora, formularz nowego projektu (§3.4) |

Mapa jest wizualizacją rzeczywistego wyniku silnika, nie tablicą przypadkowych pinezek. P0: schemat punktów kampusu i lista kroków jako alternatywa dostępna z klawiatury; P1: animacja trasy bazowej vs fuzji i dopracowana mapa. Dla Together: oś czasu z bazową czynnością oraz dodatkowymi oknami. Nie pokazuj prywatnej lokalizacji akademika/pokoju ani śledzenia na żywo. Statusy opisuj słowami i ikonami, nie tylko kolorem; zadbaj o focus, etykiety, czytelność, kontrast, reduced motion i dostępny licznik bez ciągłych komunikatów czytnika. Nie używaj etykiet typu „samotny”, „dłużnik” czy „wartość społeczna”.

## 9. Dwa scenariusze demo (jawnie fikcyjne dane)

### A — Along: jedna trasa, trzy potrzeby

Przyjmij względny czas T=moment publikacji, aby demo nie wygasało przypadkiem. Trasa bazowa na mapie kampusu (obrysy budynków, czasy pieszo z A*, szacunek): DS „Strzecha” -> Żabka przy Mrowisku -> Ksero w AEiI -> hol AEiI. Krawędzie 2 + 5 + 1 min = 8 min, a model przykładowo zakłada, że podstawowe czynności gospodarza są wliczone w bazowy harmonogram. Start T+15 min, koniec bazowy T+23 min, limit dodatkowy 8 min, accept_until=T+15 min. Pokaż wyraźnie, że wszystkie trzy punkty są już w bazowym planie; dodatkowe przystanki tylko po osobnej walidacji. Każda potrzeba ma wspólne miejsce przekazania na Wydziale, deadline >= T+41 min i zgodną dostępność. Przedmioty są już opłacone lub nie wymagają wydatków gospodarza; w demo zero prawdziwych płatności.

| Potrzeba | Dodatkowa obsługa i przekazanie |
|---|---:|
| Julia: odebrać jej gotowy, niepoufny wydruk z ksera (za zgodą punktu) | 2 min |
| Adam: odebrać opłaconą baterię 9V ze sklepu | 2 min |
| Michał: przekazać przygotowaną kopertę z Akademika na Wydziale | 2 min |
| Kasia: odbiór z dodatkowego, niezaakceptowanego punktu | niedozwolony w aktualnym planie |

Po dodaniu planu silnik znajduje trzy zgodne potrzeby, delta 6 min, czas 14 min, koniec T+29 min. Nie oznacza to trzech rzeczywiście unikniętych wyjść bez deklaracji uczestników. Zmniejsz limit z 8 do 4 min: optimum to dwie potrzeby (tie-break stabilny); zwiększ ponownie do 8: wracają trzy. Pokaż, że niezgodny punkt jest odrzucony. Gospodarz wybiera paczkę, uczestnicy na kontach demo akceptują, a system nie pozwala zarezerwować tej samej potrzeby ponownie. Zademonstruj TTL na osobnym otwartym planie z krótkim czasem lub kontrolowanym zegarem testowym, nie na potwierdzonej fuzji.

### B — Together: rzecz + umiejętność + kolejny kontakt

Ola ma plan szycia w przestrzeni wspólnej 18:00–18:45, udostępnia maszynę, podstawy szycia, dodatkowy limit 15 min (do 19:00), maksymalnie 2 uczestników. Julia ma potrzebę naprawy spodni: 10 min, zgodna dostępność 18:45–19:00. Adam potrzebuje zaszyć kieszeń: 5 min, dostępny 18:55–19:00. Wariant łączny zajmuje 15 min sekwencyjnie (Julia 18:45–18:55; Adam 18:55–19:00). Przy limicie 10 min okno kończy się o 18:55: wykonalna jest Julia, natomiast Adam nie zdąży wykonać swojej czynności przed końcem okna. Paczka dwóch jest wykluczona. Nie zakładaj opanowania szycia bez potwierdzenia. Na potrzeby demo wybierz i zakończ spotkanie Oli z Julią. Obie prywatnie wyrażają zgodę na kolejny kontakt. Julia planuje przygotowanie obiadu kolejnego dnia, ma umiejętność gotowania; Ola zgłasza chęć nauczenia się taniego posiłku. Silnik proponuje nową fuzję Together z odwróceniem ról. Gdy zgoda jednej osoby nie istnieje, propozycja Role Switch nie pojawia się.

## 10. Ryzyka i rozwiązania

| Ryzyko | Rozwiązanie / status |
|---|---|
| Cold start | Jedna społeczność, kilka kategorii, pasywne potrzeby, pilotaż z mieszkańcami. Seed jawnie fikcyjny. |
| Zaufanie | Docelowo weryfikacja uczelnianego maila przez link/OTP; sam suffix nie oznacza weryfikacji. P0 przełączane konta demo z jasną etykietą albo realne auth, jeśli gotowe. |
| Finanse | Opcjonalny limit np. 30 zł (3000 groszy), kwoty jawne, odmowa bez konsekwencji. W MVP brak integracji BLIK i brak przechowywania kodów/danych płatniczych; rozliczenie poza aplikacją tylko po uzgodnieniu. |
| Presja i nierówność | Brak długu, rankingu popularności i konieczności odwzajemniania. Role Switch wyłącznie opt-in. Karma jako hipoteza P2, bez blokowania dostępu do pomocy. |
| Niewykonanie | Anulowanie, powrót potrzeby do puli, jawne statusy, brak deklarowania gwarantowanej realizacji. |
| Ryzyko spotkań / sprzętu | Publiczne strefy, zasady właściciela, możliwość odmowy; blokowanie i zgłaszanie przed publicznym pilotażem. P0 uwzględnij blokadę w silniku. |
| Prywatność | Minimalizacja danych, brak śledzenia na żywo, bez publicznych adresów prywatnych i danych wrażliwych; autoryzacja przed wdrożeniem. |
| Niewiarygodna trasa | Jawnie schematyczne dane i szacunkowe czasy w MVP; nie podawaj ich jako pomiarów. |
| Kolizje | Atomowe rezerwacje i ponowna walidacja przed potwierdzeniem, TTL po stronie serwera. |
| Zbyt szeroki produkt | Along i Together mają wspólną mechanikę, tylko kilka presetów; zakupy grupowe i podwózki poza P0. Projekty to prosta zakładka P1 bez wpływu na silnik (§3.4). |

## 11. Konkurencja i hipoteza innowacyjności

Przegląd publicznych opisów produktów (5.12.2026), ograniczony do wybranych źródeł; nie jest pełnym audytem funkcji ani dowodem nowości światowej.

| Rozwiązanie | Znany mechanizm | Hipoteza różnicy FUSION |
|---|---|---|
| GoingAnyway — https://goinganyway.app/ | Dzielenie się wyjściem do sklepu i przyjmowanie drobnych próśb znajomych | Jeden silnik dla tras i współużycia sprzętu/umiejętności, grupowanie z ograniczeniami i Role Switch |
| Along — https://www.comealong.co/ | Studenckie plany, wspólne aktywności i wyjazdy | Matching konkretnych potrzeb do planów, koszt przyrostowy i wspólne korzystanie z zasobów |
| Repair Café — https://www.repaircafe.org/en/about/ | Wspólne naprawy z pomocą ekspertów i wolontariuszy | Dopasowanie do już zaplanowanej indywidualnej czynności i limitu dodatkowego czasu |
| Buy Nothing — https://buynothingproject.org/mobile-app oraz https://docs.buynothingproject.org/howto | Lokalna ekonomia darów, prośby i przekazywanie zasobów | Plan jako podstawowa jednostka, automatyczny matching z ograniczeniami czasowo-przestrzennymi |
| Hitch Networking — https://play.google.com/store/apps/details?id=com.hitchnetworking | Dostawy dopasowane do istniejących tras kierowców | Nie tylko transport: stacjonarne współużycie i dobrowolne odwracanie ról w kampusie |

Nie mów „nikt tego nie robi”. Wyróżnik nie polega na wynalezieniu dostaw po drodze, udostępniania sprzętu, TTL, optymalizacji ani spotkań. Hipoteza wyróżnika to ich **spójny model ukrytej dostępności planu**: jedna decyzja gospodarza i jeden silnik dla Along/Together, dynamiczne grupowanie potrzeb w budżecie delta, a po realnym wykonaniu dobrowolne wykrywanie wzajemnych okazji (Role Switch). Jury ma zobaczyć działającą różnicę, nie tylko usłyszeć hasło. Brak funkcji w przejrzanym opisie nie dowodzi jej nieistnienia.

## 12. Architektura, priorytety i kryteria akceptacji

Proponowany stack: React/TypeScript + Tailwind, Node/TypeScript lub FastAPI/Python, SQLite lub Supabase/Postgres. Wybierz to, co zespół zna. Silnik dopasowania jako czysta testowalna funkcja, baza z transakcjami, API, widoki. Prosty graf punktów kampusu; opcjonalny LLM jedynie do podpowiadania kategorii/tagów z tekstu i czytelnego opisu. Użytkownik potwierdza tagi, fallback ręczny. W razie braku klucza API całe demo działa. Nie używaj AI do wymyślania tras, liczb ani rozstrzygania bezpieczeństwa.

**P0:** dane seed i konta demo, tworzenie planów/potrzeb, oba tryby, twarde ograniczenia, grupowanie Along, sekwencyjne Together, delta i uzasadnienia, TTL, akceptacja i rezerwacja, potwierdzenie, obustronny Role Switch, czytelny interfejs i dostępność, testy oraz działające demo. P0 obejmuje schemat trasy z listą kroków, nie pełne usługi mapowe. 

**P1:** bardziej płynna animacja fuzji i porównania, szybkie presety zapisane, lepsze stany puste, historia potwierdzonych działań, opcjonalne automatyczne tagowanie i estymacje do zatwierdzenia, rzeczywiste mapy z atrybucją, jeśli zdążycie. Zakładka Projekty (§3.4): projekty, zgłoszenia i decyzje autora.

**P2:** rzeczywista weryfikacja uczelniana i zabezpieczenia produkcyjne (konieczne przed publicznym wdrożeniem), push, wspólne koszyki i agregacja zamówień (darmowa dostawa tylko przy faktycznych warunkach sklepu), rozliczenia przez zewnętrzne bezpieczne usługi, podwózki (oddzielna walidacja bezpieczeństwa i regulacji), prywatne podziękowania, fairness, skalowanie na inne kampusy/colivingi, zadania, role i współpraca wielostronna w projektach. Nie implementować craftingu w hackathonowym MVP.

| ID | Test akceptacyjny |
|---|---|
| T01 | Potrzeba dodana przed planem otrzymuje pasujące dopasowanie po publikacji planu; błędny tag/tryb/strefa nie daje wyniku. |
| T02 | Along fixture: 3 potrzeby, delta 6, 14 min łącznie (trasa 8 min z mapy kampusu), limit 8; niezaakceptowany punkt wykluczony. |
| T03 | Zmiana limitu Along na 4 daje 2 potrzeby; łączny koszt wyliczony dynamicznie. |
| T04 | Wspólny punkt liczony raz w trasie, obsługa każdej potrzeby osobno; przekazanie po deadline wyklucza wynik. |
| T05 | Together fixture: 10 + 5 = 15 min, sekwencyjne niekolidujące okna; limit 10 wyklucza paczkę dwóch. |
| T06 | Brak wymaganego sprzętu/umiejętności, niezgodne warunki lub brak wspólnego czasu -> brak wykonalnej propozycji. |
| T07 | Po TTL nie można zaakceptować nowego assignment; wcześniejszy CONFIRMED nadal obowiązuje. |
| T08 | Jednostronna akceptacja nie potwierdza; obustronna rezerwuje atomowo. Powtórzenie nie tworzy duplikatu. |
| T09 | Dwie równoczesne próby rezerwacji tej samej potrzeby: najwyżej jedna potwierdzona. Suma budżetu całego planu nieprzekroczona. |
| T10 | Zmiana planu po akceptacji jednej strony wymaga nowej zgody; anulowanie zwalnia rezerwację, jeśli potrzeba nie wygasła. |
| T11 | Dopiero oba potwierdzenia wykonania -> COMPLETED. |
| T12 | Role Switch pojawia się tylko po wzajemnej zgodzie i rzeczywistym zgodnym dopasowaniu; jednostronna chęć nieujawniona. |
| T13 | Blokada użytkownika wyklucza dopasowania. Brak LLM, map API i płatności nie blokuje demo. |
| T14 | Nawigacja klawiaturą, etykiety formularzy, statusy tekstowe i lista alternatywna do mapy. |

Kolejność prac: silnik i testy fixtures -> API/stany/akceptacje -> UI obu trybów -> Role Switch -> polish, reset danych demo i nagranie awaryjne. Jeśli czasu zabraknie, usuń P1/P2 zamiast udawać działanie P0. Zespół ma mniej niż pełne 24 h od chwili sporządzania briefu; priorytety są ważniejsze niż pełna lista API.

## 13. Rozwój, model biznesowy i mierniki

Hipoteza B2B2C: aplikacja bezpłatna dla studentów w pilotażu, potencjalna licencja dla uczelni, operatorów akademików i colivingów, oferująca narzędzia integracji oraz zagregowane dane o wykorzystaniu zasobów. Bez profilowania reklamowego i sprzedaży danych indywidualnych. Gotowość do zapłaty i efekty społeczne nie zostały potwierdzone; trzeba je zwalidować z użytkownikami i administracją. Nie obiecuj zmniejszenia samotności jako efektu klinicznego.

Mierniki: czas do pierwszego dopasowania; udział dopasowań zakończonych obustronnym potwierdzeniem; liczba wykonanych potrzeb; deklarowane wykorzystane przedmioty i przekazane umiejętności; deklarowana liczba unikniętych osobnych wyjść (tylko gdy użytkownik potwierdzi kontrfaktyczne wyjście); szacowana delta i osobno rzeczywiście deklarowany dodatkowy czas; odsetek dobrowolnych kolejnych spotkań. Liczba dopasowań to możliwości, nie wykonane przysługi ani relacje. Nie przeliczaj automatycznie na CO2 lub pieniądze bez metody i danych.

## 14. Pitch (7 minut) i definicja sukcesu

0:00–0:45 — Problem: „Za ścianą ktoś potrzebuje rzeczy, której właśnie używasz. Ktoś inny właśnie idzie tam, gdzie Ty musiałbyś pójść osobno.”

0:45–1:20 — FUSION: „Łączymy to, co i tak robisz, z tym, czego ktoś potrzebuje.” Grupa: akademiki. Wyjaśnienie Along/Together jako dwóch trybów, nie osobnych aplikacji.

1:20–3:20 — Demo Along: trzy pasywne potrzeby, nowy plan, clustering, trasa, delta +6, zmiana budżetu, akceptacja i rezerwacja.

3:20–4:45 — Demo Together: maszyna + umiejętność + wspólne okno, dołączenie i potwierdzenie.

4:45–5:40 — Role Switch: wzajemna zgoda i druga zgodna czynność z odwróconymi rolami. Pokaż, że brak zgody nie ujawnia sugestii.

5:40–6:35 — Technologia, konkurencja, bezpieczeństwo, biznes i przyszłe kierunki; uczciwie wskaż ograniczenia demo.

6:35–7:00 — Finał: „Nie musicie mieć więcej, żeby móc więcej. Nie musicie specjalnie organizować sobie czasu, żeby komuś pomóc. Wystarczy połączyć to, co już robicie.”

**Sukces:** jury widzi działający przepływ od realnego wejścia danych do dynamicznego dopasowania, odrzucenia konfliktów, zgody i nowej okazji do kontaktu. Rozumie, jaki konkretny zasób się współdzieli i dlaczego człowiek jest istotnym elementem rozwiązania. FUSION nie jest aplikacją do zdobywania znajomych poprzez swipe — tworzy warunki, w których codzienna pomoc może prowadzić do relacji.
