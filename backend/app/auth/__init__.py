"""Logowanie kontem uczelnianym (task: logowanie kontem Polsl, odznaka „Student Polsl”).

- ``microsoft``: OIDC z Microsoft Entra ID (adres logowania, wymiana kodu, sprawdzenie claimów),
- tabele i sesje są w ``app/db/accounts.py``, endpointy w ``app/api/auth.py``.

Silnik (app/engine) NIE importuje tego pakietu. Odznaka znaczy „zalogowany kontem Polsl”,
nie „zweryfikowany w USOS” (CLAUDE.md zasady 3 i 7).
"""
