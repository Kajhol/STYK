# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Aplikacja webowa mobile-first (Vite + React + TypeScript w `frontend/`, backend FastAPI serwuje `frontend/dist`). Pokazywana także na projektorze podczas demo.

## Users

**Główny użytkownik:** mieszkaniec akademika jednego kampusu technicznego (pilotaż: kampus Politechniki Śląskiej w Gliwicach), zwłaszcza pierwszoroczny, który uczy się samodzielnego życia. Pomagają też starsze roczniki, ale role nie zależą od wieku ani statusu. Każdy może tylko potrzebować pomocy i niczego nie musi oferować w zamian.

Użytkownik korzysta z telefonu, często tuż przed wyjściem albo w trakcie czynności. Robi dwie rzeczy: deklaruje to, co i tak robi („Idę na ksero za 15 min”, „O 18:00 szyję”), albo wpisuje, czego potrzebuje („Chcę naprawić spodnie”), bez znajomości nazwy narzędzia.

**Druga grupa:** jury hackathonu „Nie marnuj — podaj dalej” (demo 6.12.2026, 7 minut). **Gdy potrzeby obu grup są sprzeczne, wygrywa student.** Demo pokazuje prawdziwą aplikację; nic nie jest doklejane ani hardkodowane pod jury.

## Product Purpose

> To, co dla Ciebie jest codziennością, dla kogoś innego może być rozwiązaniem problemu.

STYK ujawnia „ukrytą dostępność” planów, które ktoś i tak realizuje, i łączy je z drobnymi potrzebami innych osób kosztem kilku dodatkowych minut. Jednostką produktu jest **plan** (okno współdzielenia): miejsce, czas, zasób, budżet dodatkowych minut (delta) i tryb pomocy.

- **Fusion Engine** w dwóch trybach jednego mechanizmu:
  - **Along** („pomogę Ci po drodze”): trasa po kampusie i drobne potrzeby po drodze, grupowane w jedną trasę.
  - **Together** („użyjmy tego razem”): stacjonarna czynność, sprzęt i/lub umiejętność, kolejne okna po bazowej czynności.
- **Role Switch:** po obustronnie potwierdzonym wykonaniu i obustronnym prywatnym opt-in silnik szuka kolejnej zgodnej okazji, najchętniej z odwróceniem ról.

Sukces: użytkownik w kilka sekund rozumie, co się dopasowało, ile dodatkowych minut to kosztuje i dlaczego, a potem świadomie akceptuje albo odmawia. Pomoc jest powodem do kontaktu; relacja jest możliwa, ale niegwarantowana.

## Positioning

Jeden silnik i jedna decyzja gospodarza obsługują zarówno trasy (Along), jak i wspólne korzystanie ze sprzętu i umiejętności (Together). Silnik grupuje potrzeby w budżecie delta pod twardymi ograniczeniami czasu i miejsca, a po realnym wykonaniu dobrowolnie wykrywa wzajemne okazje (Role Switch). To hipoteza wyróżnika, nie twierdzenie o nowości. Pokrewne produkty (GoingAnyway, Along, Repair Café, Buy Nothing, Hitch) opisuje `docs/FUSION_Concept.md` §11.

STYK **nie jest** marketplace'em, aplikacją randkową, kurierem na żądanie ani bankiem czasu. Nie pokazuje feedu profili.

**Zmiana z 5.12.2026 (decyzja zespołu):** STYK ma też zakładkę **Projekty**, w której szuka się ludzi do projektów technicznych (CAD i druk 3D, programowanie, elektronika). To odstępstwo od `docs/FUSION_Concept.md` (§2, §12: projekty jako P2), więc koncept i `CLAUDE.md` trzeba zaktualizować osobno. Projekty działają według tych samych zasad co reszta: autor sam decyduje o zgłoszeniach, odmowa nie ma konsekwencji, zgłoszenia widzi tylko autor, spotkania odbywają się w publicznych punktach.

## Operating Context

- Cykl: plan → dopasowane potrzeby → propozycja fuzji → obustronna zgoda → rezerwacja czasu i zasobów → wykonanie (potwierdzone przez obie strony) → dobrowolny kolejny kontakt.
- Pięć widoków P0: Start, Dodawanie planu/potrzeby, Fusion Radar, Szczegóły fuzji, Kolejna fuzja (`docs/FUSION_Concept.md` §8). Do tego zakładka Projekty: lista z filtrem kategorii, szczegóły ze zgłoszeniem albo decyzją autora oraz formularz nowego projektu.
- Tylko publiczne punkty kampusu na schematycznym, jawnie fikcyjnym grafie. Bez lokalizacji pokoju ani akademika i bez śledzenia na żywo.
- Propozycje mają TTL (domyślnie 15 min) liczony przez serwer; licznik w UI to tylko wizualizacja.
- Demo: dwa scenariusze na jawnie fikcyjnym seedzie (A: Along, delta 6, 24 min; B: Together, szycie 10 + 5 min oraz Role Switch), konta demo z wyraźną etykietą i zegar demo `STYK_NOW`.

## Capabilities and Constraints

- Wszystkie dopasowania, trasy, delty, statusy, limity i liczniki liczy deterministyczny silnik (`backend/app/engine/`). UI je wizualizuje i niczego nie wymyśla.
- Mapa pokazuje wynik silnika (schemat punktów kampusu) i zawsze ma alternatywę w postaci listy kroków dostępnej z klawiatury. Together pokazuje oś czasu z bazową czynnością i dodatkowymi oknami.
- LLM jest opcjonalny i tylko podpowiada tagi i opis do potwierdzenia przez użytkownika. Demo działa bez klucza LLM, map API i płatności.
- Kwoty w całkowitych groszach, czasy z offsetem, wyświetlanie w Europe/Warsaw.
- Nie przyjmujemy kodów odbioru, danych płatniczych, dokumentów poufnych ani haseł.
- Priorytety P0 > P1 > P2. Gdy brakuje czasu, wycinamy P1 i P2 zamiast udawać P0.
- Terminologia w UI: STYK (nie FUSION), Fusion Engine, Along, Together, Role Switch, „Kolejna fuzja”, delta = „dodatkowe minuty”.

## Brand Commitments

- **Nazwa:** STYK. „FUSION” to tylko robocza nazwa dokumentu.
- **Głos:** koleżeński i konkretny. Piszemy na „Ty”, jak sąsiad z akademika. Krótkie zdania, liczby podane jako wynik silnika, bez wykrzykników i bez obietnic.
- **Uczciwe komunikaty:** szacowane minuty oznaczamy jako szacunek. Nie twierdzimy, że oszczędzono CO2, pieniądze lub czas, że powstała przyjaźń ani że produkt jest „pierwszy na świecie”. Nie używamy etykiet „samotny”, „dłużnik”, „wartość społeczna” ani rankingów popularności.
- **Logo:** dwa zachodzące na siebie koła z ptaszkiem w części wspólnej (obecnie zielony i niebieski pierścień z ciemną soczewką). Wiążące.
- **Kolory trybów (wiążące):** zielony = Along, niebieski = Together, żółty jest zarezerwowany dla minut. Bez fioletu.
- **Język:** wyłącznie polski, strefa Europe/Warsaw. Wersja angielska nie jest planowana.

## Evidence on Hand

- Specyfikacja: `docs/FUSION_Concept.md` (v1.0, 5.12.2026); reguły zespołu: `CLAUDE.md`.
- Seed i scenariusze demo są **fikcyjne** i tak oznaczone. Nie ma prawdziwych użytkowników, opinii, danych pilotażowych, potwierdzonej gotowości do zapłaty ani partnerstwa z uczelnią. Niczego z tego nie wolno fabrykować.
- Model biznesowy (B2B2C, licencje dla uczelni i akademików) to hipoteza do walidacji.
- Grafiki presetów (wycięte obiekty) leżą w `frontend/src/assets/presets/`.

## Product Principles

1. **To, co i tak robisz:** punktem wyjścia jest istniejący plan, nie nowe zobowiązanie. Dołączenie ma kosztować jak najmniej minut, a ten koszt jest zawsze widoczny.
2. **Silnik mówi prawdę:** każda liczba, trasa i status pochodzi z danych i kodu, a interfejs pokazuje, dlaczego coś pasuje albo nie pasuje.
3. **Zgoda bez presji:** zgoda jest zawsze obustronna i dotyczy aktualnej wersji propozycji. Odmowa nie ma konsekwencji, nie ma długu ani wymiany jeden za jeden, a jednostronnej chęci kontaktu się nie ujawnia.
4. **Prywatność z założenia:** pokazujemy tylko publiczne punkty, bez śledzenia i bez danych wrażliwych.
5. **Student przed sceną:** projektujemy dla codziennego użytku na telefonie, a demo jest uczciwym pokazem tego samego produktu.

## Accessibility & Inclusion

- Standard: **WCAG 2.2 AA** (kryterium jury i test T14). Każda zmiana UI kończy się przebiegiem axe-core z wynikiem 0 naruszeń.
- Pełna obsługa klawiaturą z widocznym focusem i etykietami pól. Statusy pokazujemy słowami i ikonami, nie samym kolorem. Obowiązuje kontrast AA i `prefers-reduced-motion`.
- Licznik TTL nie wysyła ciągłych komunikatów do czytnika ekranu. Mapa zawsze ma tekstową listę kroków.
