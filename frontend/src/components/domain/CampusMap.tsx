import { useId } from 'react'
import type { Mode, Place } from '../../api/types.ts'
import './CampusMap.css'

/**
 * Schemat kampusu (§8): wynik silnika narysowany jak plan metra. Odcinki idą pod kątem 45° i 90°,
 * więc to schemat, nie mapa: odległości na rysunku nie są pomiarem. Rysunek jest dla oczu
 * (aria-hidden); czytnik dostaje jedno zdanie podsumowania, a lista kroków obok jest pełną alternatywą.
 */

export type MapLine = { mode: Mode; stops: Place[]; variant?: 'route' | 'base' }
export type MapMarkerKind = 'stop' | 'extra' | 'together' | 'need' | 'outside'
export type MapMarker = { place: Place; kind: MapMarkerKind }

const W = 100
const H = 72
const X = (p: Place) => 6 + p.x * 0.88
const Y = (p: Place) => 6 + p.y * 0.62

/** Odcinek najpierw po skosie 45°, potem prosto: czytelny schemat zamiast „linii w powietrzu”. */
function path(stops: Place[]) {
  if (stops.length === 0) return ''
  let d = `M ${X(stops[0])} ${Y(stops[0])}`
  for (let i = 1; i < stops.length; i++) {
    const ax = X(stops[i - 1])
    const ay = Y(stops[i - 1])
    const bx = X(stops[i])
    const by = Y(stops[i])
    const dx = bx - ax
    const dy = by - ay
    const diag = Math.min(Math.abs(dx), Math.abs(dy))
    d += ` L ${ax + Math.sign(dx) * diag} ${ay + Math.sign(dy) * diag} L ${bx} ${by}`
  }
  return d
}

/** Kolejne powtórzenia tego samego punktu łączymy (obsługa w miejscu to nie nowy odcinek). */
function uniqueStops(stops: Place[]) {
  return stops.filter((p, i) => i === 0 || p.id !== stops[i - 1].id)
}

const RANK: Record<MapMarkerKind, number> = { outside: 0, need: 1, together: 2, stop: 3, extra: 4 }

export function CampusMap({
  places = [],
  lines = [],
  markers = [],
  summary,
  emptyHint,
}: {
  /** Wszystkie publiczne punkty kampusu (tło schematu). */
  places?: Place[]
  lines?: MapLine[]
  markers?: MapMarker[]
  /** Jedno zdanie dla czytnika ekranu: co pokazuje schemat. */
  summary: string
  /** Napis na pustym schemacie, gdy nie ma żadnej trasy ani punktu. */
  emptyHint?: string
}) {
  // Jeden znacznik na punkt: wygrywa ważniejszy (dodatkowy przystanek > przystanek > reszta).
  const byPlace = new Map<string, MapMarker>()
  for (const m of markers) {
    const prev = byPlace.get(m.place.id)
    if (!prev || RANK[m.kind] > RANK[prev.kind]) byPlace.set(m.place.id, m)
  }
  const shown = [...byPlace.values()]
  // Numery w kolejności trasy (pierwsza linia nie-bazowa), potem pozostałe znaczniki. Używane na wąskim schemacie zamiast podpisów.
  const route = lines.find((l) => l.variant !== 'base')
  const order: string[] = []
  for (const p of route ? uniqueStops(route.stops) : []) if (!order.includes(p.id) && byPlace.has(p.id)) order.push(p.id)
  for (const m of shown) if (!order.includes(m.place.id)) order.push(m.place.id)
  const num = (id: string) => order.indexOf(id) + 1
  const background = places.filter((p) => !byPlace.has(p.id))
  const empty = lines.length === 0 && shown.length === 0
  const gridId = `cmap-grid-${useId().replace(/:/g, '')}`

  return (
    <figure className="cmap">
      <p className="visually-hidden">{summary}</p>
      <div className="cmap__canvas" aria-hidden="true">
        <svg className="cmap__svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" focusable="false">
          <defs>
            <pattern id={gridId} width="4" height="4" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="0.32" className="cmap__grid-dot" />
            </pattern>
          </defs>
          <rect width={W} height={H} fill={`url(#${gridId})`} />
          {lines
            .filter((l) => l.variant === 'base')
            .map((l, i) => (
              <path key={`b${i}`} d={path(uniqueStops(l.stops))} className="cmap__line cmap__line--base" pathLength={1} />
            ))}
          {lines
            .filter((l) => l.variant !== 'base')
            .map((l, i) => (
              <g key={`r${i}`} className={`cmap__route cmap__route--${l.mode.toLowerCase()}`}>
                <path d={path(uniqueStops(l.stops))} className="cmap__casing" />
                <path d={path(uniqueStops(l.stops))} className="cmap__line" pathLength={1} style={{ animationDelay: `${i * 180}ms` }} />
              </g>
            ))}
        </svg>

        {/* Pusty schemat pokazuje nazwy publicznych punktów, żeby było widać, po czym silnik układa trasy. */}
        {background.map((p) =>
          empty ? (
            <span
              key={p.id}
              className={`cmap__marker cmap__marker--place ${X(p) > 52 ? 'cmap__marker--flip' : ''}`}
              style={{ left: `${(X(p) / W) * 100}%`, top: `${(Y(p) / H) * 100}%` }}
            >
              <span className="cmap__dot" />
              <span className="cmap__label">{p.label}</span>
            </span>
          ) : (
            <span key={p.id} className="cmap__point" style={{ left: `${(X(p) / W) * 100}%`, top: `${(Y(p) / H) * 100}%` }} title={p.label} />
          ),
        )}

        {shown.map((m) => {
          const right = X(m.place) > 52
          return (
            <span
              key={m.place.id}
              className={`cmap__marker cmap__marker--${m.kind} ${right ? 'cmap__marker--flip' : ''}`}
              style={{ left: `${(X(m.place) / W) * 100}%`, top: `${(Y(m.place) / H) * 100}%` }}
            >
              <span className="cmap__dot">
                <span className="cmap__num">{num(m.place.id)}</span>
              </span>
              <span className="cmap__label">{m.place.label}</span>
            </span>
          )
        })}

        {empty && emptyHint ? <p className="cmap__empty">{emptyHint}</p> : null}
      </div>
      {order.length ? (
        <ol className="cmap__key" aria-hidden="true">
          {order.map((id) => (
            <li key={id}>
              <span className="cmap__key-num">{num(id)}</span> {byPlace.get(id)!.place.label}
            </li>
          ))}
        </ol>
      ) : null}
    </figure>
  )
}

/** Legenda: każdy kolor ma też słowo i kształt (nie tylko kolor). */
export function MapLegend({ items }: { items: { kind: 'along' | 'together' | 'base' | 'extra' | 'need' | 'outside'; label: string }[] }) {
  return (
    <ul role="list" className="cmap-legend">
      {items.map((it) => (
        <li key={it.kind} className="cmap-legend__item">
          <span className={`cmap-legend__swatch cmap-legend__swatch--${it.kind}`} aria-hidden="true" />
          {it.label}
        </li>
      ))}
    </ul>
  )
}
