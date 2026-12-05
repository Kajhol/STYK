"""Jedyne miejsce, które woła LLM (Anthropic Messages API, structured outputs).

- Bez klucza ``ANTHROPIC_API_KEY`` albo bez pakietu ``anthropic`` zwraca ``None`` i asystent używa reguł.
- Każdy błąd sieci, limitu, odmowy czy nieprawidłowego JSON-a to też ``None``: demo nie może paść przez LLM.
- Odpowiedź jest ograniczona schematem JSON; i tak waliduje ją kod wywołujący (wartości tylko z katalogu).
- Do LLM trafia wyłącznie tekst wpisany przez użytkownika i publiczny katalog, bez danych innych osób.
"""

from __future__ import annotations

import json
import logging
from collections.abc import Callable

from app import config

log = logging.getLogger(__name__)

# (system, tekst użytkownika, schemat JSON) -> słownik zgodny ze schematem albo None.
JsonCompleter = Callable[[str, str, dict], dict | None]


def enabled() -> bool:
    return bool(config.ANTHROPIC_API_KEY)


def complete_json(system: str, user_text: str, schema: dict) -> dict | None:
    if not enabled():
        return None
    try:
        import anthropic  # import leniwy: brak pakietu nie blokuje startu aplikacji
    except ImportError:
        log.warning("Brak pakietu anthropic, asystent działa na regułach.")
        return None
    try:
        client = anthropic.Anthropic(
            api_key=config.ANTHROPIC_API_KEY,
            timeout=config.LLM_TIMEOUT_SECONDS,
            max_retries=config.LLM_MAX_RETRIES,
        )
        response = client.messages.create(
            model=config.LLM_MODEL,
            max_tokens=2048,
            system=system,
            messages=[{"role": "user", "content": user_text}],
            output_config={"effort": "low", "format": {"type": "json_schema", "schema": schema}},
        )
    except anthropic.APIError as error:
        log.warning("LLM niedostępny (%s), asystent działa na regułach.", type(error).__name__)
        return None
    if response.stop_reason != "end_turn":
        log.warning("LLM zakończył z powodem %s, asystent działa na regułach.", response.stop_reason)
        return None
    text = next((block.text for block in response.content if block.type == "text"), "")
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        return None
    return data if isinstance(data, dict) else None
