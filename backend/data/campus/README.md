# Mapa kampusu: dane wejściowe

`campus_nogo.json` to obrysy budynków i wejścia narysowane przez Igora (zespół STYK) na boardzie Miro,
wersja z 5.12.2026 (41 budynków, 50 wejść). Współrzędne to piksele boardu, oś y w dół.
Fioletowy obrys to przeszkoda (no-go), zielony odcinek na obrysie to wejście. Budynek B21 ma dziedziniec
(`holes`), do którego wchodzi się tylko przez budynek. B01, B04, B06, B14, B20, B22 i B38 nie mają
oznaczonego wejścia.

## Jak z tego powstaje mapa w aplikacji

1. `scripts/calibrate_osm.py` (jednorazowo): dopasowuje obrysy do budynków Politechniki z OpenStreetMap
   i wylicza skalę. Wynik: 0,9135 m na piksel, obrót -1,82°, mediana odchyłki konturów 5,1 m.
   Przy okazji budynki dostają nazwy i adresy z OSM (np. B27 = Wydział AEiI). Obrys B22 to dziś parking,
   więc nie jest przeszkodą (`EXCLUDED`).
2. `scripts/campus_map.py`: przelicza obrysy na metry, przypina punkty STYK do wejść budynków albo obiektów z OSM,
   buduje graf widoczności wokół budynków i liczy A* między każdą parą punktów.
   Zapisuje `app/campus/campus_map.json`.
3. Seed bierze z tego pliku punkty i minuty przejść (krawędzie grafu), silnik liczy po nich Dijkstrą,
   a `GET /api/map` oddaje geometrię frontendowi.

## Wysokości budynków (pod widok 3D)

`heights_gugik.json` to wycinek modeli 3D budynków GUGiK (LoD1, Gliwice, powiat 2466; z BDOT10k, dachy
ze skanowania laserowego, dane bezpłatne do dowolnego wykorzystania). Tworzy go `scripts/campus_heights.py`
z rozpakowanej paczki (polecenie pobrania w docstringu skryptu); paczka nie trafia do repo.
Skrypt przelicza PUWG 1992 (EPSG:2180) na lokalny układ metrów i zapisuje podstawę każdej bryły oraz
wysokość `dach - grunt`. `campus_map.py` przypisuje bryły do obrysów Igora (co najmniej 30% podstawy
w obrysie; gdy obrys jest przesunięty, najbliższa wolna bryła do 20 m o podobnej powierzchni:
`height_source: "gugik_nearest"`). Mediana pokrycia brył z obrysami: 85%, co potwierdza kalibrację z OSM.
Bez danych (`height_m: null`): B14, B29, B38.

Po zmianie mapy uruchom `python scripts/campus_map.py` w `backend/` i zacommituj wynik.
Test `tests/test_campus_map.py` pilnuje, że plik w repo to dokładnie wynik skryptu.

Nazwy budynków i skala: © OpenStreetMap contributors, licencja ODbL.
