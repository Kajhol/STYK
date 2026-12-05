"""Zamknięty katalog dla asystenta: jedyne wartości, które AI może zaproponować.

Katalog powstaje z danych bazy (presety, zdolności, wymagania tagów, publiczne punkty) w warstwie API.
Dzięki temu LLM wybiera z listy, a nie wymyśla tagów ani miejsc (zasada 4: AI tylko podpowiada).
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass

from app.engine.model import Capability, Mode, Place


@dataclass(frozen=True, slots=True)
class Catalog:
    # Tag rezultatu potrzeby -> tryby, w których występuje (z presetów).
    need_tags: Mapping[str, frozenset[Mode]]
    # Publiczne punkty kampusu: id -> etykieta.
    places: Mapping[str, str]
    # Zdolności, które gospodarz może zaoferować: tag -> Capability (typ, etykieta, warunki).
    capabilities: Mapping[str, Capability]
    # Preset -> tagi zdolności typowe dla tej czynności.
    preset_capabilities: Mapping[str, tuple[str, ...]]
    # Tag rezultatu czynności stacjonarnej (Together, jeden punkt) -> ten punkt.
    tag_places: Mapping[str, str]

    def modes_for(self, tags: Iterable[str]) -> frozenset[Mode]:
        modes: set[Mode] = set()
        for tag in tags:
            modes |= self.need_tags.get(tag, frozenset())
        return frozenset(modes) or frozenset(Mode)


def build_catalog(
    presets: Iterable[dict],
    places: Iterable[Place],
    capabilities: Mapping[str, Capability],
    tag_requirements: Mapping[str, frozenset[str]],
) -> Catalog:
    need_tags: dict[str, set[Mode]] = {}
    preset_capabilities: dict[str, tuple[str, ...]] = {}
    tag_places: dict[str, str] = {}
    for preset in presets:
        mode = Mode(preset["mode"])
        for tag in preset["tags"]:
            need_tags.setdefault(tag, set()).add(mode)
            if mode is Mode.TOGETHER and len(preset["place_ids"]) == 1:
                tag_places.setdefault(tag, preset["place_ids"][0])
        preset_capabilities[preset["id"]] = tuple(cap["tag"] for cap in preset["capabilities"])
    for tag in tag_requirements:
        need_tags.setdefault(tag, set())
    return Catalog(
        need_tags={tag: frozenset(modes) for tag, modes in sorted(need_tags.items())},
        places={place.id: place.label for place in places},
        capabilities=dict(sorted(capabilities.items())),
        preset_capabilities=preset_capabilities,
        tag_places=tag_places,
    )
