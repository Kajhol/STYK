# contract/

Wspólny kontrakt między `backend/` (B) i `frontend/` (C) dla FUSION ([docs/FUSION_Concept.md](../docs/FUSION_Concept.md) §6–§7).

- Kontrakt API i fixtures JSON powstają w tasku **1.4**. Punkt wyjścia: tabela API z §7
  (`/places`, `/presets`, `/plans`, `/needs`, `/plans/{id}/matches`, `/needs/{id}/matches`, `/fusions`,
  `/assignments/{id}/accept|decline|cancel|complete|follow-up`, `/follow-ups`) i stany z §6.
- Konwencje: daty ISO 8601 ze strefą, pieniądze w całkowitych groszach (`*_grosz`), minuty nieujemne,
  `mode`: `ALONG` | `TOGETHER`, szacunki oznaczone polem `estimated: true`.
- `fixtures/*.json`: przykładowe odpowiedzi API dla scenariuszy demo A (Along) i B (Together) z §9.
  Dane fikcyjne. CI sprawdza, czy każdy plik jest poprawnym JSON-em.
- **Zasada:** każda zmiana w `contract/` idzie **osobnym PR-em** (bez innych zmian), który zatwierdza druga osoba (B lub C).
