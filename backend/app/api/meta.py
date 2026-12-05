"""GET /api/meta: informacje o instancji potrzebne frontendowi od pierwszego ekranu.

- ``demo_mode``: UI musi jawnie oznaczyć dane syntetyczne (FUSION_Concept §0: seed jawnie fikcyjny),
- ``now``: zegar aplikacji (może być zegarem demo), żeby frontend nie używał zegara przeglądarki,
- ``llm_enabled``: czy dostępne są podpowiedzi tagów z LLM; bez klucza użytkownik wybiera tagi ręcznie.
"""

from fastapi import APIRouter
from pydantic import BaseModel

from app import clock, config

router = APIRouter(tags=["meta"])


class Meta(BaseModel):
    name: str
    version: str
    demo_mode: bool
    now: str
    timezone: str
    llm_enabled: bool


@router.get("/meta", response_model=Meta)
def get_meta() -> Meta:
    return Meta(
        name="STYK",
        version=config.APP_VERSION,
        demo_mode=config.DEMO_MODE,
        now=clock.to_iso(clock.now()),
        timezone=config.DISPLAY_TIMEZONE,
        llm_enabled=bool(config.ANTHROPIC_API_KEY),
    )
