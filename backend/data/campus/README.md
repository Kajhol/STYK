# Mapa kampusu: dane wejściowe

`campus_nogo.json` to obrysy budynków i wejścia narysowane przez Igora (zespół STYK) na boardzie Miro,
wersja z 5.12.2026 (41 budynków, 50 wejść). Współrzędne to piksele boardu, oś y w dół.
Fioletowy obrys to przeszkoda (no-go), zielony odcinek na obrysie to wejście. Budynek B21 ma dziedziniec
(`holes`), do którego wchodzi się tylko przez budynek. B01, B04, B06, B14, B20, B22 i B38 nie mają
oznaczonego wejścia.

## Jak z tego powstaje mapa w aplikacji

1. `scripts/calibrate_osm.py` (jednorazowo): dopasowuje obrysy do budynków Politechniki z OpenStreetMap
   i wylicza skalę. Wynik: 0,9135 m na piksel, obrót -1,82°, mediana odchyłki konturów 5,1 m.
   Przy okazji budynki dostają nazwy z OSM (np. B19 = Biblioteka Główna, B27 = Wydział AEiI).
2. `scripts/campus_map.py`: przelicza obrysy na metry, przypina punkty STYK do wejść budynków,
   buduje graf widoczności wokół budynków i liczy A* między każdą parą punktów.
   Zapisuje `app/campus/campus_map.json`.
3. Seed bierze z tego pliku punkty i minuty przejść (krawędzie grafu), silnik liczy po nich Dijkstrą,
   a `GET /api/map` oddaje geometrię frontendowi.

Po zmianie mapy uruchom `python scripts/campus_map.py` w `backend/` i zacommituj wynik.
Test `tests/test_campus_map.py` pilnuje, że plik w repo to dokładnie wynik skryptu.

Nazwy budynków i skala: © OpenStreetMap contributors, licencja ODbL.
