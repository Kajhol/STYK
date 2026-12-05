"""Schematyczny graf kampusu i najkrótsze czasy przejścia (FUSION_Concept §7).

Czasy liczymy wyłącznie po krawędziach grafu (Dijkstra). Nie ma fallbacku na linię prostą
ani na współrzędne x/y: brak ścieżki oznacza „nieosiągalne”, a nie „zgadnij odległość”.
Krawędzie są dwukierunkowe (przejście piesze). Czasy są szacunkiem i tak je opisujemy w UI.
"""

from __future__ import annotations

import heapq
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from functools import cache

from app.engine.model import Edge


@dataclass(frozen=True, slots=True)
class Path:
    minutes: int
    place_ids: tuple[str, ...]


class CampusGraph:
    """Graf nieskierowany z wagami w minutach. Nieaktywne krawędzie są pomijane."""

    def __init__(self, edges: Iterable[Edge]) -> None:
        adjacency: dict[str, dict[str, int]] = {}
        for edge in edges:
            if not edge.active:
                continue
            for a, b in ((edge.from_place_id, edge.to_place_id), (edge.to_place_id, edge.from_place_id)):
                neighbours = adjacency.setdefault(a, {})
                # Przy zdublowanej krawędzi bierzemy krótszą, wynik nie zależy od kolejności danych.
                neighbours[b] = min(edge.travel_minutes, neighbours.get(b, edge.travel_minutes))
        self._adjacency = {place: dict(sorted(n.items())) for place, n in sorted(adjacency.items())}
        self._from = cache(self._dijkstra)

    @property
    def place_ids(self) -> frozenset[str]:
        return frozenset(self._adjacency)

    def _dijkstra(self, source: str) -> tuple[dict[str, int], dict[str, str]]:
        distances = {source: 0}
        previous: dict[str, str] = {}
        queue = [(0, source)]
        while queue:
            distance, place = heapq.heappop(queue)
            if distance > distances[place]:
                continue
            for neighbour, minutes in self._adjacency.get(place, {}).items():
                candidate = distance + minutes
                # Remis rozstrzyga ID poprzednika, żeby ścieżka była deterministyczna.
                if candidate < distances.get(neighbour, candidate + 1) or (
                    candidate == distances[neighbour] and place < previous.get(neighbour, place)
                ):
                    distances[neighbour] = candidate
                    previous[neighbour] = place
                    heapq.heappush(queue, (candidate, neighbour))
        return distances, previous

    def minutes(self, source: str, target: str) -> int | None:
        """Najkrótszy czas przejścia albo ``None``, gdy punkty nie są połączone."""
        if source == target:
            return 0
        distances, _ = self._from(source)
        return distances.get(target)

    def path(self, source: str, target: str) -> Path | None:
        if source == target:
            return Path(0, (source,))
        distances, previous = self._from(source)
        if target not in distances:
            return None
        places = [target]
        while places[-1] != source:
            places.append(previous[places[-1]])
        return Path(distances[target], tuple(reversed(places)))

    def route_minutes(self, place_ids: Sequence[str]) -> int | None:
        """Czas trasy przez punkty w podanej kolejności (suma najkrótszych odcinków).

        Kolejne powtórzenia tego samego punktu nic nie kosztują, więc wspólny punkt liczy się raz.
        """
        total = 0
        for source, target in zip(place_ids, place_ids[1:], strict=False):
            leg = self.minutes(source, target)
            if leg is None:
                return None
            total += leg
        return total

    def reachable(self, source: str, target: str) -> bool:
        return self.minutes(source, target) is not None
