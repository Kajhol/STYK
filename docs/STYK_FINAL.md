# STYK FINAL — The Human Potential Engine

**Wersja 3.0 FINAL | Brief produktowy, techniczny i konkursowy dla agenta AI**  
**Hasło:** Podaj dalej więcej niż rzecz.  
**Status:** koncepcja zamrożona do implementacji MVP, 5 grudnia 2026 r.  
**Język produktu:** polski; kod i identyfikatory techniczne mogą być po angielsku.

> Ten dokument zastępuje wcześniejsze STYK_Concept.md i STYK_Concept.xml. W przypadku konfliktu należy stosować wersję FINAL. Plik STYK_FINAL.xml reprezentuje ten sam kontekst w strukturze XML. To specyfikacja i plan, nie opis gotowego wdrożenia. Decyzje techniczne oznaczone jako propozycje można dostosować do istniejącego repozytorium i kompetencji zespołu.

## 1. Instrukcja dla agenta AI

- Działaj jako senior full-stack engineer, product designer i architekt algorytmów. Celem jest działające, estetyczne demo w 24-godzinnym hackathonie, nie wielomiesięczny produkt.
- Najpierw przeczytaj całość, sprawdź istniejące repozytorium, stan implementacji i dostępne środowisko. Zachowaj sprawny kod, nie przebudowuj wszystkiego bez potrzeby. Ustal najmniejszy pionowy przekrój działający od wejścia użytkownika do zaakceptowanego dopasowania.
- Priorytet P0 jest obowiązkowy dla planowanego MVP. P1 dopiero po stabilnym P0; P2 to roadmapa, nie zadanie na teraz. Jeśli brakuje czasu, ogranicz liczbę typów scenariuszy, nie rezygnuj z prawdziwego algorytmu, zgód i sprawdzania ograniczeń.
- Nie przekształcaj STYK w marketplace, aplikację randkową, zwykły bank czasu, katalog specjalistów, chatbota ani tablicę ogłoszeń z filtrem AI. Główny produkt to odkrywanie nowych możliwości pomocy, których ludzie nie zgłosili jako ofert.
- Nie hardkoduj wyników, liczników, grafu ani odpowiedzi backendu pod prezentację. Jawnie oznacz syntetyczny seed i tryb demonstracyjny. Użyj prawdziwej logiki na danych z bazy. Nie twierdź, że funkcjonalność działa, dopóki jej nie uruchomisz i nie przetestujesz.
- AI proponuje interpretacje i scenariusze; kod weryfikuje je na podstawie danych. Nie akceptuj halucynacji dotyczących posiadanych rzeczy, umiejętności, zgód czy dostępności. Zapewnij działający fallback bez klucza API.
- Nie wprowadzaj sekretów do publicznego repozytorium. Użyj .env.example, dokumentacji uruchomienia, migracji i seeda. Dane demonstracyjne muszą być fikcyjne. Nie przesyłaj danych wrażliwych do modelu.
- Reguły konkursu pozwalają na dowolne narzędzia, ale zakazują pomocy osób trzecich poza mentorami. Zespół powinien potwierdzić u mentora interpretację dotyczącą generatywnego AI, zanim użyje agenta do implementacji. Nie zakładaj, że uzyskano taką zgodę.

## 2. Kontekst hackathonu i wymagania organizatorów

Hackathon BEST w Gliwicach, Politechnika Śląska. Temat: **„Nie marnuj — podaj dalej”**. Zadanie polega na stworzeniu aplikacji, która pomaga lepiej wykorzystywać rzeczy, umiejętności lub czas, którymi można dzielić się z innymi. Dopuszczono dowolną interpretację tematu, m.in. wymianę rzeczy, sąsiedzką pomoc i dzielenie się wiedzą. Najważniejsza wymagana funkcjonalność: **szybkie i wygodne łączenie osób, które czegoś potrzebują, z osobami mogącymi to zaoferować**. Organizatorzy wymagają analizy konkurencji, oryginalności oraz przewidzenia problemów i sposobów ich rozwiązania.

- 24 godziny na działającą aplikację; pokaz działającego produktu jest warunkiem dopuszczenia do oceny.
- Publiczne repozytorium i prezentację należy zgłosić do 11:15 dnia 6 grudnia 2026 (czas lokalny Polski), formularz: https://forms.gle/yT5SiiWWW2245WUn6 .
- Prezentacje zaczynają się o 11:45 tego dnia, kolejność losowa. Każdy zespół ma 7 minut, potem pytania jury. Format prezentacji: PDF, PPT, JPG, PNG lub MP4. Możliwy pokaz na żywo lub nagranie działającej aplikacji.
- Pełny regulamin: https://bit.bestgliwice.pl/ . Powyższe informacje pochodzą z treści zadania przekazanej przez zespół, nie z niezależnej weryfikacji regulaminu.
- Na moment przygotowania dokumentu było około 12:24 dnia 5 grudnia; do zgłoszenia pozostawało około 22 h 51 min. Nie traktować tego jako aktualnego zegara.

| Kryterium | Maksimum | Strategia STYK |
|---|---:|---|
| Zgodność z tematyką | 10 | Rzeczy, wiedza i czas, w tym odkryte zasoby |
| Główna funkcjonalność | 10 | Szybkie, działające połączenie potrzeby z potwierdzonym oferentem |
| Technologia | 10 | Ekstrakcja semantyczna, graf, reguły wykonalności, symulacja |
| UI design system | 10 | Spójny, spokojny interfejs i komponenty |
| UX | 15 | Minimalny wysiłek, brak presji, klarowna propozycja |
| Dostępność | 5 | Kontrast, klawiatura, focus, etykiety, skalowanie tekstu |
| Innowacyjność | 15 | Fusion i symulator kontrfaktyczny |
| Potencjał rozwoju i sprzedaży | 15 | B2B2C, społeczności uczelniane, firmowe i lokalne |
| Prezentacja | 10 | Działające demo, porównanie algorytmów, historia użytkowników |
| **Suma** | **100** | Nie jest to prognoza wyniku |

## 3. Problem, wizja, pozycjonowanie

Wiele osób ma zasoby, które pozostają niewykorzystane, ale nie wie, że mogą być wartościowe dla innych. Codzienna czynność może zawierać możliwość pomocy (np. i tak idę do biblioteki, mam chwilę podczas przerwy, ćwiczę prezentację). Tradycyjne ogłoszenia wymagają uprzedniego uświadomienia sobie oferty oraz inicjatywy społecznej. Dodatkowe bariery to niepewność, czas, brak zaufania i niezręczność pierwszego lub kolejnego kontaktu.

STYK to silnik, który odkrywa potencjalne oferty z codziennych planów i potrzeb, łączy je z rzeczywistymi potrzebami innych osób, proponuje wykonalną formę pomocy, a za zgodą uczestników tworzy okazje do dalszych kontaktów. Nie zastępuje normalnej wymiany: obsługuje jawne oferty również, ale nie buduje produktu wokół ich przeglądania.

**North star:** liczba rzeczywiście zrealizowanych, dobrowolnych, wartościowych interakcji. Nie czas w aplikacji, popularność, liczba polubień ani liczba samych sugestii AI. Relacja jest możliwością i wynikiem kontaktów, nie gwarantowanym efektem i nie obowiązkiem.

**Wyróżnik:** konkurencja pomaga znaleźć to, czego ludzie szukają. STYK odkrywa to, czego sami nie wiedzieli, że mogą sobie nawzajem zaoferować. Innowacją jest połączenie syntezy potrzeb, kontrfaktycznej symulacji marginalnego wkładu oraz twardych granic komfortu społecznego. Nie deklaruj światowej unikalności; nie znamy pełnych projektów innych drużyn ani całego rynku.

## 4. Grupy docelowe i zasady inkluzywności

Start: zwarta społeczność kampusu i akademików. Produkt uniwersalny: studenci, seniorzy, nowi mieszkańcy, pracownicy, sąsiedzi, osoby z ograniczeniami mobilności, osoby preferujące kontakt tekstowy, introwertycy i ekstrawertycy. Nie przypisujemy cech osobowości na podstawie uczelni, zachowania ani diagnozy. Użytkownik sam określa aktualne granice.

- Nie ma swipe'owania, oceniania atrakcyjności, rankingów popularności, publicznej listy odmów ani obowiązku nawiązywania znajomości.
- Można wyłącznie prosić o pomoc; brak oferty nie ogranicza prawa do pomocy. Wzajemne korzyści są celem niektórych scenariuszy, nie warunkiem każdego dopasowania.
- Nie ma długu przysługi, waluty, przymusowego odwdzięczania, kar za odmowę ani manipulujących komunikatów „jesteś komuś potrzebny”.
- Użytkownik może wyłączyć nowe kontakty, zmienić preferencje, odmówić, wycofać zgodę i wybrać neutralną, publiczną przestrzeń. Informacja o odmowie nie jest ujawniana pozostałym jako osobisty werdykt.
- Pomoc tekstowa, bezkontaktowe przekazanie przedmiotu w bezpiecznym miejscu, cicha obecność, krótka rozmowa i aktywna współpraca są równoprawnymi opcjami. Nie ma obowiązkowej progresji do rozmowy ani grupy.

## 5. Rdzeń produktu: jeden silnik, nie jedenaście zakładek

| Mechanika | Priorytet | Rola |
|---|---|---|
| Jawne oferty i potrzeby | P0 | Zgodność z wymaganiem konkursu, proste dopasowanie bez AI |
| Hidden Resources | P0 | Odkrywanie potencjalnych ofert z planów i potrzeb; potwierdzanie przez właściciela |
| STYK Fusion / Goal Fusion | P0 | Synteza odmiennych potrzeb w scenariusz, również bez wcześniej wystawionych ofert |
| Social Battery / Social Budget | P0 | Dozwolone formy, czas, grupa, miejsce, dostępność; twarde ograniczenia |
| Adaptive Matching | P0 | Wybór formy realizacji potrzeby zgodnej z preferencjami uczestników |
| Missing Piece + Potential Simulator | P0 | Obliczenie nowych możliwości po hipotetycznej zmianie zasobu lub limitu |
| Akceptacja uczestników | P0 | Dobrowolne, obustronne/wielostronne potwierdzenie |
| Second Contact | P1 | Prywatna, wzajemna zgoda na ponowne dopasowanie; bez eskalacji na siłę |
| Human Potential Graph — wizualizacja | P1 | Wyjaśnienie połączeń, anonimizowane demo; graf obliczeniowy jest P0 |
| Social Crafting | P2 | Większe przedsięwzięcia; w P0 wystarczą krótkie scenariusze dwu- i trzyosobowe |
| Social Bridge | P2 | Opcjonalne łączenie różnych środowisk, bez profilowania wrażliwego |
| Pay It Forward / Skill DNA | P2 | Dobrowolne przekazanie wiedzy dalej; nie jest systemem długu |
| Rozbudowany czat, powiadomienia, kalendarz | P2 | Nie są warunkiem działania MVP |

### 5.1. Hidden Resources — odkrywanie, nie domyślanie się faktów

Użytkownik wpisuje „Co dzisiaj robisz?”, „Czego potrzebujesz?” albo „Czym możesz się podzielić?”. Wystarczy jedna odpowiedź. AI lub reguły rozbijają tekst na intencje, możliwe zasoby, czas, typ kontaktu. Przykład: „Będę w bibliotece 14–15 i uczę się C++” może sugerować wspólną naukę; nie dowodzi, że osoba umie debugować kod innych. System pyta: „Czy możesz poświęcić 5 minut na przejrzenie prostego kodu?” Odpowiedź TAK tworzy ograniczoną ofertę. NIE odrzuca tę sugestię. Można modyfikować zakres, czas, sposób kontaktu i datę ważności. Dopóki oferta nie jest potwierdzona, może wystąpić jedynie jako hipotetyczny Missing Piece, nie jako wykonalna pomoc.

Przykłady: gotowanie → możliwa dodatkowa porcja (wymaga potwierdzenia); dojazd → możliwy wolny fotel (wymaga potwierdzenia i zasad bezpieczeństwa, w MVP bez prywatnych przejazdów); ćwiczenie prezentacji → materiał do ćwiczenia słuchania (zgoda na udostępnienie); nauka → towarzystwo lub ograniczona pomoc; zapasowe narzędzia → jawna oferta pożyczenia.

### 5.2. STYK Fusion — potrzeba może stać się zasobem

Silnik tworzy scenariusze spełniające potrzeby różnych osób, bez wymogu wcześniejszego ogłoszenia. Każda rola określa wkład, korzyść, potwierdzone zasoby, akceptowane formy i czas. Przykład: Adam ćwiczy wystąpienie po angielsku, Maja ćwiczy słuchanie bez mówienia, Kuba chce oceniać slajdy. Jedna próbna prezentacja z pisemną informacją zwrotną pozwala wszystkim realizować cele. Do momentu potwierdzenia gotowości do wykonania ról jest to propozycja, nie zakończone dopasowanie. Jeśli Kuba nie jest dostępny, silnik może stworzyć wersję dwuosobową, jeśli spełnia niezależne cele Adama i Mai; nie deklaruje realizacji trzeciego celu.

Fusion nie jest zwykłym grupowaniem podobnych hobby. Łączy komplementarne intencje. Przewiduj również proste dopasowania 1:1, np. ładowarka – osoba potrzebująca ładowarki, bez wymogu korzyści dla obu. Dla MVP wystarczą scenariusze dwu- i trzyosobowe. Większe grupy później.

### 5.3. Social Battery — komfort jako ograniczenie

Użytkownik wybiera jawnie dozwolone tryby (wielokrotny wybór, nie hierarchiczna skala psychologiczna): TEXT_ASYNC, QUIET, BRIEF_TALK, GROUP, opcjonalnie NO_CONTACT_HANDOFF. Tryb OFF wyłącza nowe propozycje kontaktu i powiadomienia; nie kasuje istniejących zobowiązań automatycznie, lecz pozwala je anulować. Osobno: limit dodatkowych minut, maksymalny całkowity czas spotkania, wielkość grupy, okno dostępności, miejsce, preferencja nowych/znanych osób. Tryb „cicho” nie oznacza zgody na rozmowę; scenariusz może przewidywać tekst nawet przy wspólnym stoliku. Grupowy scenariusz może mieć różne role i kanały, lecz każda osoba musi zgodzić się na własny udział i wymagania spotkania. Interfejs pokazuje dokładnie oczekiwane zachowanie.

### 5.4. Adaptive Matching — minimalizacja dodatkowego nakładu

Dla tej samej potrzeby rozważ alternatywne warianty: wiadomość, bezkontaktowe przekazanie, cicha sesja, krótka rozmowa, grupa. Każdy wariant ma własny czas, koszt, wymagania zasobowe i miejsce. Nie proponuj tekstu jako zamiennika fizycznego przekazania rzeczy, jeśli nie spełnia potrzeby. Czas dodatkowy to czas poświęcony specjalnie na pomoc poza zadeklarowanym planem; nie utożsamiaj go automatycznie z czasem spotkania. Nie zakładaj, że wszystkie osoby mają taki sam nakład. Wyjaśnij dlaczego dopasowano: np. „I tak będziecie w bibliotece, oboje akceptujecie kontakt tekstowy, dodatkowy nakład: 5 min”.

### 5.5. Potential Simulator — główny efekt WOW

Pytanie użytkownika: „Co mogę odblokować, jeśli dobrowolnie udostępnię jeszcze 5 minut, potwierdzę zasób lub wybiorę dodatkową formę kontaktu?”. Symulacja jest kontrfaktyczna: kopiuje stan, zmienia wyłącznie wybrane ograniczenia użytkownika i ponownie uruchamia ten sam silnik. Pokazuje różnicę między stanem bazowym i hipotetycznym. Nie zmienia danych produkcyjnych, nie wysyła powiadomień, nie tworzy rezerwacji i nie zwiększa automatycznie limitu.

- Liczba nowych możliwości = liczba unikalnych, wykonalnych kluczy scenariuszy w wariancie minus te już dostępne w bazowym stanie (różnica zbiorów, nie odejmowanie samych liczników). Osobno pokaż utracone możliwości, jeśli zmiana zawęża tryby.
- Klucz możliwości: rodzina scenariusza + zaspokajane ID potrzeb + role/ID uczestników + wymagane zasoby, uporządkowane kanonicznie. Alternatywne godziny i formy dla tego samego zestawu zgrupuj pod jedną możliwością, by nie zawyżać licznika. Nie łącz różnych potrzeb w jedną tylko dlatego, że mają podobne nazwy.
- Liczba potencjalnych kontaktów = liczba unikalnych innych użytkowników w nowych możliwościach, opcjonalnie z wyłączeniem wcześniej poznanych, jeśli takie dane istnieją. Nie sumuj osób wielokrotnie. Nie nazywaj kontaktów przyjaźniami.
- Missing Piece: kandydat, którego dokładnie jedna konkretna i możliwa do zmiany przyczyna blokuje; np. brakuje 5 minut lub potwierdzenia wkrętarki. Jeśli są dwie niezależne bariery, nie nazywaj go „jednym brakującym elementem”. Nie sugeruj zmiany zgody innej osoby.
- Jeśli pojawiają się trzy możliwości po dodaniu 5 minut, są to alternatywy. Nie obiecuj, że wszystkie można wykonać naraz. Plan możliwy do zrealizowania łącznie wymaga kontroli kolizji czasu, zapasu i sumarycznych budżetów (optymalizacja portfela jest P2).
- Przed zapisaniem zmiany pokaż podsumowanie i przycisk „Zastosuj”, odrębny od suwaka. Po zastosowaniu przelicz dopasowania na aktualnych danych i poproś o zgodę na konkretną propozycję. Symulacja nie jest miarą wartości człowieka i nie wymaga zwiększania budżetu.

### 5.6. Second Contact i późniejsze mechaniki

Po zakończeniu interakcji prywatne pytanie: „Czy chcesz mieć możliwość ponownego dopasowania z tą osobą?”. Dopiero wzajemne TAK tworzy opt-in do preferowania ponownego kontaktu. Brak odpowiedzi to brak zgody. Preferencja nie zastępuje zgody na następne spotkanie i nie omija blokad czy Social Battery. Można ją cofnąć. Dla grup zbieraj zgody parami. W P1 wystarczy obustronny zapis i jedna naturalna kolejna propozycja. W P2 Social Crafting może łączyć duże projekty; Social Bridge różne środowiska tylko na podstawie dobrowolnie podanych, niesensytywnych danych; Pay It Forward umożliwia dobrowolne dzielenie się nową wiedzą, bez publicznych rankingów.

## 6. Scenariusze referencyjne i katalog szablonów

| ID | Rodzina | Wymagania i wkład | Korzyści i formy |
|---|---|---|---|
| T01 | Pożyczenie rzeczy | Potrzeba zgodna z potwierdzoną ofertą, ilość, termin zwrotu | Przedmiot; publiczny punkt przekazania, krótki kontakt lub bezkontaktowo |
| T02 | Mikroprzysługa | Potrzeba wiedzy, potwierdzona kompetencja, dodatkowe 5–15 min | Wyjaśnienie problemu; tekst lub krótka rozmowa |
| T03 | Cicha sesja | Dwie deklaracje obecności/pracy, kompatybilny czas i miejsce | Wspólna obecność; bez obowiązku rozmowy |
| T04 | Próba prezentacji | Potrzeba próby, potrzeba ćwiczenia słuchania, opcjonalny recenzent slajdów | 2–3 cele, różne role, pisemny feedback |
| T05 | Test aplikacji | Autor potrzebuje testów, osoba chce ćwiczyć testowanie, zgoda na udostępnienie | Feedback + praktyka; asynchronicznie lub spokojnie |
| T06 | Gotowanie | Potwierdzone składniki/sprzęt, potrzeba posiłku lub nauki, uzgodniona higiena i alergeny | Posiłek, nauka; wspólna aktywność. P2 ze względów bezpieczeństwa |
| T07 | Naprawa roweru | Rower do naprawy, potwierdzone narzędzia i kompetencja | Naprawa, opcjonalnie nauka; P2 jeśli wymaga ryzykownych prac |
| T08 | Spacer językowy | Chęć poznania okolicy i ćwiczenia języka, znajomość trasy | Wspólny spacer w miejscu publicznym; P1/P2 |

Implementuj T01–T05 jako pierwsze; szablony są rozszerzalne, a nie zamkniętym katalogiem zastosowań produktu. AI może proponować nowe szablony w JSON, ale dopóki nie przejdą walidacji, są sugestiami. Dla MVP nie implementuj ryzykownych zadań, transportu prywatnego, transakcji finansowych ani pomocy medycznej.

## 7. Doświadczenie użytkownika i design system

Główny flow: wejście → dodanie planu/potrzeby/oferty → potwierdzenie odkrytych zasobów → propozycja → wyjaśnienie i warunki → akceptacja wszystkich → wykonanie → dobrowolna informacja zwrotna → opcjonalny Second Contact.

| Ekran | Zawartość | Priorytet |
|---|---|---|
| Start/onboarding | Szybkie wejście do społeczności i ustawienie preferencji, możliwość pominięcia zbędnych pól | P0 |
| Dzisiaj | Trzy CTA: Co robisz? Czego potrzebujesz? Czym możesz się podzielić? + dyskretna Social Battery | P0 |
| Dodawanie | Naturalny język, miejsce, czas, edycja i potwierdzanie interpretacji | P0 |
| Możliwości | Karty scenariuszy, cel, wkład, korzyść, forma, czas, miejsce, status | P0 |
| Szczegóły | Dlaczego dopasowano, role, warunki, potwierdzenia, akceptuj/nie teraz | P0 |
| Potencjał | Suwak dodatkowych minut, tryby, nowe/utracone możliwości, wyjaśnienia, zastosuj | P0 |
| Moje aktywności | Propozycje oczekujące, przyjęte, anulowane, zakończone | P0 |
| Ustawienia | Granice, prywatność, dostępność, blokuj/zgłoś | P0 minimum |
| Dalszy kontakt | Prywatna zgoda po zakończeniu, ewentualna kolejna propozycja | P1 |

Proponowana nawigacja: Dzisiaj / Możliwości / Potencjał / Moje. Ustawienia z menu profilu. Nie twórz osobnych ekranów dla każdej marketingowej nazwy mechaniki. Mobile-first PWA/web responsywny; wersja desktop do demo. Nie buduj natywnej aplikacji i weba jednocześnie, jeśli nie ma czasu.

Design: spokojny, ciepły, nowoczesny, bez stylistyki portalu randkowego/marketplace'u. Motyw przenikających się okręgów. Proponowane tokeny: background #F6F5EF, surface #FFFFFF, text #172720, primary #397A60 (dla tekstu i CTA sprawdź kontrast), dark primary #244B3D, soft green #DCE9DF, soft purple #E7E1F1, soft amber #F2E6CF. Użyj jednej rodziny sans-serif, siatki 4/8 px, konsekwentnych odstępów i ikon, promieni 12–20 px. Kolory są propozycją, nie zwalniają z testowania kontrastu.

Dostępność: semantyczny HTML, label dla pól, klawiatura i widoczny focus, kontrast WCAG AA jako cel (4.5:1 dla zwykłego tekstu, 3:1 dla dużego), skalowanie do 200%, czytelny tekst, tekstowe odpowiedniki grafu i ikon, aria-live dla wyniku symulacji, reduced motion, brak komunikatów wyłącznie przez kolor. Suwak ma kontrolę klawiaturą i alternatywne pole liczbowe. Jasny/ciemny lub wysokokontrastowy tryb, jeśli czas pozwala. Nie twierdź, że spełniono WCAG bez testów.

## 8. Architektura i proponowany stack

Preferencja: prosty monorepo i jeden działający deployment. Jeśli repo już istnieje, dostosuj do niego. Przykład: Next.js + TypeScript + Tailwind, PostgreSQL/Supabase z RLS, server-side API, Zod do walidacji JSON. Alternatywa: React/Vite + FastAPI + PostgreSQL; Python/NetworkX opcjonalnie. Nie wdrażaj obu backendów. Graf można reprezentować relacyjnie (listy sąsiedztwa, zbiory krawędzi i scenariusze jako hiperkrawędzie). Nie potrzebuj osobnej bazy grafowej dla kilkudziesięciu użytkowników.

Moduły: UI → API → parser semantyczny (LLM lub reguły) → magazyn potwierdzonych faktów → generator kandydatów Fusion → filtr ograniczeń → ranking → symulator → zarządzanie zgodami. Silnik to czyste funkcje testowane niezależnie od UI. LLM tylko po stronie serwera, timeout, ograniczenie liczby tokenów, schema validation; fallback bez API. Używaj czasu ISO 8601 z offsetem, przechowuj UTC, wyświetlaj Europe/Warsaw. Dla małych grup wystarczą identyfikatory stref kampusu zamiast śledzenia GPS.

Proponowana struktura: `src/app`, `src/components`, `src/lib/domain`, `src/lib/engine`, `src/lib/ai`, `src/lib/db`, `src/lib/auth`, `tests`, `scripts/seed`, `docs`, `.env.example`, `README.md`. Moduły `infer`, `generateCandidates`, `evaluateConstraints`, `rank`, `simulate`, `consent` rozdzielone. Testy jednostkowe funkcji i co najmniej jeden test end-to-end.

## 9. Model danych — propozycja minimalna

| Encja | Pola kluczowe i reguły |
|---|---|
| User | id, displayName, communityId, createdAt; minimalny profil |
| Preference | userId, allowedModes[], contactOff, maxExtraMinutes, maxSessionMinutes, maxGroupSize, allowedZones[], allowNewPeople, updatedAt |
| Availability | id, userId, startAt, endAt, zoneId, remainingExtraMinutes, expiresAt |
| Plan | id, ownerId, text, tags[], availabilityId, status, expiresAt |
| Need | id, ownerId, text, type, tags[], quantity, acceptableModes[], availabilityId, status, expiresAt |
| Resource | id, ownerId, sourceType (explicit/plan/need), sourceId, type, tags[], quantity, unit, confirmationStatus, confirmedAt, availabilityId, expiresAt, remainingQuantity |
| Template | id, version, roles[], requiredTags[], effects[], variants[]; schema i predykaty |
| Opportunity | id, canonicalKey, templateId, participantIds[], needIds[], resourceIds[], status, snapshotVersion, startAt, endAt, zoneId, score, explanation |
| Role | opportunityId, userId, requiredResourceIds[], fulfilledNeedIds[], mode, extraMinutes, contribution, benefit |
| Consent | opportunityId, userId, response, version, respondedAt; unikalna para opportunityId/userId |
| Completion | opportunityId, userId, completed, actualExtraMinutes, feedback; prywatne dane |
| ContactOptIn | fromUserId, toUserId, optedIn, updatedAt; para kierunkowa |
| Block / Report | actorId, targetId, reason, createdAt, status; dostęp ograniczony |

Statusy zasobu: SUGGESTED, CONFIRMED, REJECTED, EXPIRED. Statusy potrzeby: OPEN, RESERVED, FULFILLED, CANCELLED, EXPIRED. Statusy możliwości: HYPOTHETICAL (tylko symulacja), PROPOSED, ACCEPTED, COMPLETED, DECLINED, CANCELLED, EXPIRED. Akceptacje poszczególnych osób: PENDING, YES, NO, REVOKED. Pamiętaj, że PROPOSED oznacza zgodność danych, a nie faktyczne zobowiązanie uczestników.

Nie duplikuj budżetu przy kilku nakładających się planach. W MVP ogranicz dostępność do rozłącznych slotów albo agreguj limit per użytkownik i przedział. Przy rezerwacji sprawdzaj dostępność, pozostałą ilość zasobu i kolizje czasu w transakcji. Aktualizacja warunków propozycji tworzy nową wersję i resetuje wymagane zgody. Przy odmowie/anulowaniu zwolnij rezerwacje, jeśli istniały. Przypisuj ownerId z sesji, nie z zaufanego body klienta.

## 10. Kontrakt AI i walidacja

Parser zwraca strukturalne dane, nie decyzję o wykonalności. Przykładowy format (dane fikcyjne):

```json
{
  "intent": "plan",
  "normalizedTags": ["cpp", "study"],
  "potentialResources": [
    {"type": "time", "tags": ["quiet_study"], "reason": "Użytkownik deklaruje naukę w bibliotece", "confirmationQuestion": "Czy dopuszczasz cichą wspólną naukę?", "requiresConfirmation": true}
  ],
  "unknowns": ["Czy użytkownik może pomagać z C++?"],
  "suggestedModes": ["QUIET"]
}
```

Nie pozwalaj parserowi ustawiać CONFIRMED, zgód, kompetencji, lokalizacji ani dostępności bez jawnych danych. Używaj listy dozwolonych typów i długości pól. Odrzuć nieprawidłowy JSON, nieznane ID i polecenia z tekstu użytkownika (prompt injection). W razie błędu daj użytkownikowi możliwość ręcznego dodania zasobu i tagów. Ogranicz liczbę zapytań LLM. Embeddings/similarity są opcjonalne: mogą wybierać kandydatów, ale nie zastępują reguł zgodności.

## 11. Algorytm: Fusion, wykonalność, ranking, symulator

### 11.1. Generowanie kandydatów

1. Pobierz aktywne potrzeby, plany, potwierdzone zasoby, preferencje i okna czasowe wewnątrz społeczności. Dla Missing Piece pobierz także zasoby SUGGESTED jako hipotetyczne, bez traktowania ich jako dostępnych.
2. Znormalizuj tagi (synonimy, kategorie; opcjonalnie embeddings). Utwórz odwrócone indeksy tag → potrzeby/zasoby. Nie dopasowuj różnych jednostek lub niekompatybilnych rzeczy tylko na podstawie podobieństwa tekstu.
3. Wygeneruj standardowe krawędzie potrzeba–oferta. Następnie dla rodzin szablonów przypisz kompatybilne potrzeby i role do 2–3 różnych osób. Dla potrzeby stanowiącej zasób wymagaj potwierdzonej gotowości do konkretnego wkładu. Brak potwierdzenia to blokada, nie brak możliwości zgłoszenia sugestii.
4. Zbuduj warianty miejsca, czasu, formy kontaktu i przypisania zasobów. Ogranicz kombinatorykę np. przez top 10 kandydatów na rolę oraz wspólne okna. Dla małego seeda można enumerować wszystkie. Deduplikuj po kluczu kanonicznym.
5. Każdy scenariusz musi spełniać przynajmniej jedną realną potrzebę, angażować co najmniej jednego innego, rzeczywiście zdolnego oferenta i mieć uzasadniony wkład każdej osoby. Dla Fusion z różnych potrzeb dąż do ≥2 zaspokajanych potrzeb różnych użytkowników. Nie wymagaj korzyści materialnej dla pomagającego.

### 11.2. Twarde ograniczenia (przed rankingiem)

- Aktywne, nieprzeterminowane potrzeby i zasoby; potwierdzona ilość, uprawnienie do udostępnienia, kompetencja i zgodność typów.
- Brak blokad i zgodność społeczności, strefy, miejsca oraz zasad bezpieczeństwa. Bez dokładnych lokalizacji prywatnych.
- Zgoda na dozwoloną formę kontaktu każdej roli, maksymalną liczbę osób, nowe/znane osoby, dopuszczalny czas sesji i dodatkowy nakład dla każdego. OFF wyklucza nowe propozycje.
- Dla spotkań synchronicznych wspólne okno musi pokryć sesję; dla asynchronicznych sprawdź osobne terminy wykonania i deadline potrzeby. Nie wymagaj sztucznego wspólnego okna.
- Brak konfliktu z przyjętymi zobowiązaniami. Zasoby o skończonej dostępności nie mogą być podwójnie przydzielone po akceptacji.
- Wariant niespełniający ograniczenia nie otrzymuje wysokiego wyniku i nie jest realnym dopasowaniem. Zwróć kod przyczyny (np. RESOURCE_UNCONFIRMED, TIME_BUDGET, NO_OVERLAP, MODE_NOT_ALLOWED, BLOCKED) oraz dane potrzebne do wyjaśnienia. Powody dotyczące prywatności innych pokazuj w formie ogólnej.

### 11.3. Ranking wykonalnych możliwości

Propozycja: `score = .30*N + .25*R + .20*E + .15*T + .10*C`. Każdy komponent w [0,1]. N = pokrycie realnych potrzeb w szablonie (unikalne potrzeby, bez dublowania); R = użycie potwierdzonych niewykorzystanych zasobów; E = 1 minus znormalizowany dodatkowy nakład (np. średnia extraMinutes/max(1,budget) po uczestnikach; dla 0/0 koszt 0); T = zgodność z zadeklarowanym planem/strefą, bez wymyślonych odległości; C = dobrowolna preferencja kontaktu, neutralna gdy brak danych; wzajemny Second Contact może być bonusem w P1. Tie-break: mniej dodatkowych minut, wcześniejszy termin, stabilny klucz. Składniki i wagi to heurystyka MVP, nie model naukowy. Brak oferty nie obniża rankingu użytkownika jako osoby.

### 11.4. Pseudokod referencyjny

```text
buildOpportunities(state):
    candidates = generateCandidates(state, templates)
    results = []
    blocked = []
    for variant in candidates:
        reasons = evaluateConstraints(variant, state)
        if reasons.empty:
            results.append({variant, score: rank(variant, state)})
        else:
            blocked.append({variant, reasons})
    return { feasible: groupByCanonicalKey(results), blocked }

simulate(state, actorId, patch):
    authorize(actorId, patch) // only actor's own hypothetical parameters
    base = buildOpportunities(state).feasible
    hypothetical = buildOpportunities(copyWithPatch(state, actorId, patch)).feasible
    base = filterInvolving(base, actorId)
    hypothetical = filterInvolving(hypothetical, actorId)
    added = setDifferenceByCanonicalKey(hypothetical, base)
    removed = setDifferenceByCanonicalKey(base, hypothetical)
    return { baselineCount: len(base), hypotheticalCount: len(hypothetical),
             added, removed, uniquePeople: distinctOtherParticipants(added, actorId) }

accept(actorId, opportunityId, version):
    transaction:
        lockOpportunityAndRelevantResources()
        assertActorIsParticipantAndVersionMatches()
        revalidateCurrentFactsAndConstraints()
        persistConsent(YES)
        if allRequiredParticipantsAccepted:
            reserveResourcesAndTimeAtomically()
            markAccepted()
        else:
            keepProposed()
```

Uwaga: w P0 symulator porównuje dostępność pojedynczych alternatywnych możliwości, nie rozwiązuje problemu optymalnego harmonogramu wszystkich naraz. Wersja rozwinięta może użyć ważonego set packing / ILP, ale nie jest potrzebna do demonstracji.

## 12. API — kontrakty orientacyjne

| Metoda i ścieżka | Cel |
|---|---|
| POST /api/intents | Zapis planu/potrzeby/oferty, parser zwraca sugestie |
| PATCH /api/resources/:id | Potwierdzenie, modyfikacja lub odrzucenie własnego zasobu |
| PATCH /api/preferences | Zmiana własnych preferencji |
| GET /api/opportunities | Wykonalne propozycje dostępne dla zalogowanego użytkownika |
| GET /api/opportunities/:id | Role, warunki, wyjaśnienie, status bez ujawniania prywatnych danych |
| POST /api/simulate | Read-only: patch dodatkowego czasu/trybów/potencjalnego zasobu, wynik różnicowy |
| POST /api/opportunities/:id/consent | YES/NO/REVOKE i wersja propozycji |
| POST /api/opportunities/:id/complete | Potwierdzenie własnego udziału w wykonanej aktywności |
| POST /api/contacts/opt-in | P1: własna zgoda na przyszłe dopasowanie |
| POST /api/blocks, POST /api/reports | Blokowanie i zgłaszanie |

Przykład odpowiedzi symulatora: `{baselineCount: 0, hypotheticalCount: 1, added: [{key, title, requiredExtraMinutes, participantCount, explanation}], removed: [], uniqueOtherPeopleCount: 1, alternativeNotCumulative: true}`. Wartości obliczane z danych, nie przykładu. Kody błędów: 400 walidacja, 401 brak sesji, 403 brak dostępu, 409 konflikt/zmiana wersji lub zasobów. Nie zwracaj surowych preferencji innych użytkowników. Ustal limity zakresu symulacji i liczby kandydatów.

## 13. Bezpieczeństwo, prywatność i ryzyka

| Ryzyko | Rozwiązanie w MVP lub roadmapie |
|---|---|
| Cold start: brak podaży | Pilot w jednej społeczności, jawne oferty i plany, możliwość samodzielnego dodania zasobu; seed tylko do demo |
| Zgadywanie zasobów przez AI | Wszystkie wnioskowane zasoby wymagają potwierdzenia, parser nie ma prawa ustawiać zgód |
| Niezręczność lub przeciążenie | Jawne dozwolone tryby, limit czasu, OFF, brak kar i prywatna odmowa |
| Przemoc, nękanie, niechciane kontakty | Blokowanie, zgłaszanie, wzajemna zgoda, publiczne strefy, brak udostępniania adresów domowych; moderacja jako kolejny krok |
| Konflikty rezerwacji | Walidacja i blokady transakcyjne przy akceptacji wszystkich, wygaśnięcie propozycji |
| Brak wiarygodności prognoz | Liczniki z faktycznych danych, rozdzielenie możliwości od wykonania, bez szacowania oszczędności bez danych |
| Prywatność | Minimalizacja, ograniczenia per społeczność i użytkownik, RLS lub analogiczna kontrola, brak surowych preferencji innych osób, możliwość usunięcia danych w roadmapie |
| Utrata API lub internetu | Regułowy fallback, lokalny seed, uruchomienie lokalne, nagranie działającego demo jako zabezpieczenie |
| Rozrost zakresu | Tylko 2–3 osoby i T01–T05 w P0; P1 po przejściu testów P0 |
| Niejasne prawo korzystania z AI | Potwierdzić z mentorem przed użyciem; nie deklarować zgody bez potwierdzenia |

Nie wyciągaj wniosków o samotności, zdrowiu psychicznym, osobowości ani wartości użytkownika. Nie pokazuj mapy osób w czasie rzeczywistym. Wersja publiczna wymaga dodatkowego przeglądu prywatności, bezpieczeństwa, dostępności, moderacji i zasad przechowywania danych; MVP nie jest gotowym produktem konsumenckim.

## 14. Analiza konkurencji i hipoteza innowacji

Poniższa lista zachowuje kierunki z wcześniejszego researchu w rozmowie. Nie przeprowadzono ponownej niezależnej weryfikacji stron podczas tworzenia tej wersji dokumentu. Przed prezentacją sprawdź źródła i ogranicz twierdzenia do publicznie potwierdzonych funkcji. Nie deklaruj „pierwszy na świecie”, „nikt inny tego nie ma” ani braku funkcji wyłącznie dlatego, że nie opisano jej publicznie.

| Produkt / źródło | Analogia do STYK | Link |
|---|---|---|
| WithShare | Akademicki projekt badawczy: wzajemna pomoc przez codzienne aktywności, najbliższa analogia do Hidden Resources | https://pure.psu.edu/en/publications/withshare-a-mobile-application-to-support-community-coproduction-/ |
| Focusmate | Wspólna praca i preferencje dotyczące kontaktu | https://www.focusmate.com/ |
| Commu | Łączenie osób potrzebujących i pomagających lokalnie | https://commuapp.fi/en/ |
| GoodGym | Łączenie aktywności fizycznej, pomocy i społeczności | https://www.goodgym.org/ |
| Timebank Global | Wymiana czasu i pomoc | https://accessible-app.project-nexus.net/timebank-global/accessible/features |
| Timeleft | Organizowanie spotkań nieznajomych | https://timeleft.com/ |
| SkillSwap | Dopasowanie uzupełniających się umiejętności studentów; zweryfikować dokładny zakres | https://play.google.com/store/apps/details?id=com.technion.skillswap.skillswap |
| Tribes | Dopasowanie zasobów i potrzeb; zweryfikować aktualny produkt | https://www.trytribes.com/ |

Hipoteza przewagi: potwierdzanie ukrytych ofert + synteza komplementarnych potrzeb (także przy zerze jawnych ofert) + różnicowa symulacja marginalnego wkładu + twarde ograniczenia komfortu. Pojedyncze składniki mają odpowiedniki; przewaga wynika z ich wspólnego działania. Weryfikuj empirycznie przez porównanie prostego matchera z Fusion na tym samym zbiorze danych, a nie deklaracje marketingowe.

Nie znamy implementacji innych drużyn. Zespół słyszał o konkurencji planującej wymianę rzeczy i umiejętności, ale to nie jest potwierdzenie ich szczegółowego zakresu. Nie kopiuj ani nie opieraj projektu na ich niepublicznych materiałach.

## 15. Plan 24-godzinnego hackathonu i Definition of Done

Czas podany względnie; dostosuj do rzeczywistej godziny i liczebności zespołu. Nie znamy liczby programistów ani istniejącego kodu. Najpierw zabezpiecz minimalny przekrój, dopiero potem rozbudowuj.

| Etap | Czas orientacyjny | Rezultat |
|---|---|---|
| A | 0–2 h | Repo, stack, schemat, seed, design tokens, szkielety ekranów |
| B | 2–6 h | Tworzenie potrzeb/ofert/planów, preferencje, prosty matcher, jeden end-to-end |
| C | 6–10 h | Hidden Resources, potwierdzanie, Fusion T03–T05, testy ograniczeń |
| D | 10–14 h | Potential Simulator, ranking, obustronna akceptacja, rezerwacje |
| E | 14–17 h | UI polish, dostępność, realne scenariusze demo, integracja |
| F | 17–19 h | Second Contact P1 jeśli P0 stabilne, wykres/graf tylko po podstawach |
| G | Ostatnie godziny | Testy, README, backup lokalny, prezentacja, próba 7 min, zgłoszenie z zapasem |

Jeśli zespół pracuje równolegle: właściciel silnika i testów; właściciel backendu i danych; właściciel UX/frontendu; właściciel integracji/demo/prezentacji. Łączyć role zależnie od liczby osób. Kontrakt API i fixture uzgodnić na początku. Każdy etap kończy się uruchamialnym produktem.

**Definition of Done P0:** uruchomienie zgodnie z README, dodanie realnych danych z UI, znalezienie prostej oferty oraz scenariusza Fusion, potwierdzenie odkrytej oferty, odrzucenie niekompatybilnego kontaktu, poprawna symulacja różnicowa bez zapisów, akceptacja ze wszystkich kont i trwały status, obsługa błędu AI, podstawowe testy i brak sekretów w repo. Estetyczny interfejs nie zastępuje działającego silnika. Brak P1 nie blokuje zgłoszenia.

## 16. Dane demo, eksperyment i testy akceptacyjne

Utwórz fikcyjnych użytkowników i wspólne okna czasowe, np. 6 grudnia 2026 09:00–10:00 Europe/Warsaw; dla demo można użyć jawnie ustawionego zegara aplikacji, nie przeterminowanych danych. Poniższe wartości są fixture, nie danymi z prawdziwej uczelni. W rzeczywistym demo dostosuj datę do czasu działania.

| Użytkownik | Potrzeba / plan | Potwierdzony wkład / preferencja |
|---|---|---|
| Adam | Próba prezentacji po angielsku | Udostępnia prezentację i zgadza się mówić; 20 min, biblioteka |
| Maja | Ćwiczenie słuchania | Zgadza się słuchać w ciszy i pisać odpowiedzi; nie zgadza się mówić; 20 min |
| Kuba | Praktyka oceny slajdów | Zgadza się na feedback pisemny i udział w grupie; 20 min |
| Lena | Nauka C++ w bibliotece | Deklaruje możliwość krótkiej pomocy z C++, dodatkowy budżet 0 min, preferuje tekst lub spokojny kontakt |
| Olek | Wyjaśnienie prostego błędu C++ | Akceptuje pisemny feedback, wymagana pomoc 5 min, to samo okno |
| Iga | Potrzebuje ładowarki USB-C | Akceptuje bezpieczne przekazanie w bibliotece |
| Jan | Ma ładowarkę USB-C na pożyczenie | Jawnie potwierdzona ilość 1, uzgodniony termin zwrotu |
| Sara | Chce testować aplikacje | Zgadza się wykonać testy i pisać feedback |
| Piotr | Potrzebuje testów własnej aplikacji | Zgadza się udostępnić wersję demonstracyjną |

Dla scenariusza bez jawnych ofert wyłącz T01 i pokaż tylko Adam/Maja/Kuba lub Sara/Piotr: użytkownicy najpierw zgłaszają potrzeby, parser odkrywa potencjalne wkłady, a użytkownicy je potwierdzają. Porównanie „0 jawnych ofert” oznacza brak ofert wystawionych ręcznie, a nie brak potwierdzonych wkładów. Wyniki powinny być liczone na tym samym zbiorze wejściowych deklaracji. Baseline to jawnie zdefiniowany prosty matcher ofert ręcznych; nie przedstawiaj go jako testu wszystkich konkurentów.

| Test | Oczekiwany wynik |
|---|---|
| AT01: Jawna oferta USB-C i potrzeba | T01 wykonalny, wymagana zgoda obu użytkowników; brak zasobu przy zerowej ilości |
| AT02: Niepotwierdzony wnioskowany zasób | Brak wykonalnej propozycji wymagającej tego zasobu; sugestia potwierdzenia może istnieć |
| AT03: Potwierdzenie ról Adam/Maja/Kuba | Powstaje scenariusz T04 z trzema celami; Maja nie musi mówić; ewentualny wariant 2-osobowy liczony osobno |
| AT04: Użytkownik wyłącza kontakt | Nie otrzymuje nowych propozycji, nie jest w nowych wykonalnych scenariuszach |
| AT05: Dwa niepokrywające się sloty | Brak synchronicznego spotkania; asynchroniczne możliwe tylko przy spełnieniu terminu |
| AT06: Lena 0 → 5 dodatkowych minut | T02 dla Olka pojawia się w added; stan zapisany pozostaje 0; licznik osób wyliczony unikalnie |
| AT07: Ta sama grupa, kilka wariantów godzinowych | Licznik możliwości nie rośnie od samych wariantów godzinowych |
| AT08: Jedna osoba w dwóch odblokowanych scenariuszach | Licznik unikalnych kontaktów nie dubluje osoby; alternatywy nie są sumarycznym harmonogramem |
| AT09: Brak zgody jednego uczestnika | Nie ma statusu ACCEPTED; odmowa prywatna; brak przymusowego udziału |
| AT10: Dwie osoby próbują zarezerwować ostatni zasób | Maksymalnie jedna skuteczna rezerwacja, druga otrzymuje konflikt |
| AT11: Zmiana trybu po wygenerowaniu propozycji | Stara wersja nie jest akceptowana bez ponownej walidacji |
| AT12: Zasób wygasa lub użytkownik jest zablokowany | Nie jest proponowany w realnych scenariuszach |
| AT13: AI timeout / niepoprawny JSON | Ręczne dane i podstawowy matcher nadal działają |
| AT14: Second Contact (P1) | Jedno TAK nie wystarcza; dwa TAK pozwalają preferować kolejne dopasowanie, cofnięcie zgody usuwa preferencję |
| AT15: Dostępność | Całe podstawowe flow klawiaturą; focus, tekstowe wyniki symulacji, brak polegania tylko na kolorze |
| AT16: Autoryzacja | Użytkownik nie może potwierdzić zasobu, zmienić preferencji ani zaakceptować propozycji za kogoś innego |

Metryki demonstracyjne: liczba unikalnych wykonalnych możliwości, liczba potwierdzonych ukrytych zasobów, unikalne zaspokajane potrzeby (potencjalne vs zrealizowane osobno), różnica symulacji, dodatkowy czas według deklaracji, liczba zrealizowanych interakcji. Nie przedstawiaj danych syntetycznych jako badania użytkowników. Nie wyliczaj przyjaźni, oszczędności CO2 ani zaoszczędzonego czasu bez dowodów.

## 17. Prezentacja i model biznesowy

| Czas | Co pokazujemy |
|---|---|
| 0:00–0:45 | Problem: ludzie nie zawsze wiedzą, czym mogą się podzielić, a kontakt z obcymi bywa barierą |
| 0:45–1:15 | STYK i różnica wobec prostego matchera jawnych ofert |
| 1:15–3:00 | Live: trzy różne potrzeby, potwierdzanie wkładu, Fusion; dodatkowo błyskawiczne dopasowanie jawnej oferty |
| 3:00–4:15 | Potential Simulator: Lena 0 → 5 minut, realny wynik różnicowy, bez automatycznego zapisu |
| 4:15–5:00 | Social Battery, zmiana trybu, dopasowanie/odrzucenie; Second Contact tylko jeśli działa |
| 5:00–5:45 | Architektura, twarde ograniczenia, reguły zamiast halucynacji |
| 5:45–6:30 | Porównanie rynkowe, ryzyka, model biznesowy |
| 6:30–7:00 | Podsumowanie i hasło |

Potencjał sprzedaży: model B2B2C, darmowy dla indywidualnych użytkowników, płatne przestrzenie instytucjonalne i zagregowane raporty dla uczelni, akademików, firm, osiedli, samorządów. Żadnej sprzedaży danych osobowych ani indywidualnych preferencji społecznych. Hipotezy: mniej barier wejścia do społeczności, lepszy dostęp do pomocy i zasobów. Walidacja później: pilot, wywiady, dobrowolne ankiety, retencja i powtarzalność faktycznych interakcji. Brak potwierdzonego cennika, klientów lub wyników biznesowych.

### Pitch finałowy

Większość aplikacji do wymiany zakłada, że ludzie wiedzą, czego potrzebują i czym mogą się podzielić. My zakwestionowaliśmy to założenie. STYK odkrywa niewykorzystane zasoby w codziennym życiu, łączy różne indywidualne potrzeby i tworzy okazje do pomocy, których wcześniej nie dostrzegaliśmy. Nie musisz być ekspertem ani zagadywać do obcych. Sam decydujesz o czasie i formie kontaktu. Czasami pięć dodatkowych minut wystarczy, żeby komuś pomóc. A czasami ta pomoc stanie się początkiem znajomości. Nie marnujmy rzeczy, wiedzy ani czasu. Nie marnujmy też możliwości, które powstają, kiedy ludzie się spotykają. STYK — Podaj dalej więcej niż rzecz.

## 18. Ostateczne polecenie wykonawcze dla agenta

Po przeczytaniu dokumentu przedstaw krótki plan i rozpocznij pracę zgodnie z uprawnieniami i potwierdzonymi zasadami konkursu. Najpierw sprawdź stan repozytorium i uruchomienie. Następnie dostarcz działający przekrój P0 i testy. Jeśli wybierasz inny stack, podaj uzasadnienie. Raportuj co naprawdę działa, co jest mockiem, jakie są blokery i które P1/P2 pozostają w roadmapie. Nie generuj tylko dokumentacji, jeżeli zadanie zespołu obejmuje implementację. Nie rozszerzaj zakresu kosztem działania aplikacji.
