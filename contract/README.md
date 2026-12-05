# contract/

Wspólny kontrakt między `backend/` (B) i `frontend/` (C).

- Kontrakt API i fixtures JSON powstają w tasku **1.4**.
- `fixtures/*.json`: przykładowe odpowiedzi API (dane fikcyjne). CI sprawdza, czy każdy plik jest poprawnym JSON-em.
- **Zasada:** każda zmiana w `contract/` idzie **osobnym PR-em** (bez innych zmian), który zatwierdza druga osoba (B lub C).
