## Task ClickUp

CU-<taskid> — link:

## Co się zmienia

-

## Jak sprawdzić

- [ ] Zmiany tylko w folderze z taska (`backend/` · `frontend/` · `docs/`)
- [ ] Backend: `cd backend && pytest && ruff check . && ruff format --check .`
- [ ] Frontend: `cd frontend && npm run lint && npm test && npm run build`
- [ ] Jeśli zmieniam `contract/`: to osobny PR, bez innych zmian
- [ ] Dociągnąłem `main` przed otwarciem PR (`git pull origin main`)
- [ ] Nic nie jest zahardkodowane pod demo (delta, dopasowania, statusy liczy silnik), brak sekretów
- [ ] Silnik: które testy akceptacyjne T01–T14 z `docs/FUSION_Concept.md` §12 obejmuje ten PR:

## Zrzut ekranu / GIF (jeśli UI)
