import { useEffect, useId, useState } from 'react'
import { useApi } from '../../api/ApiContext.tsx'
import type { CampusMapData, MapPoint, Mode, Place } from '../../api/types.ts'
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

/* ===== Prawdziwa mapa kampusu (GET /api/map) =====
   Geometria w metrach przeliczona do tego samego układu 100 × 72 co schemat, więc znaczniki, podpisy,
   linie, animacja i CSS działają bez zmian. Wycinek = okolica punktów (z marginesem) w proporcjach płótna. */
const geoCache = new WeakMap<object, Promise<CampusMapData | null>>()

/** Mapa z API, pobrana raz na całą aplikację; null w trybie atrapy albo przy błędzie (wtedy schemat). */
function useCampusGeo(): CampusMapData | null {
  const api = useApi()
  const [geo, setGeo] = useState<CampusMapData | null>(null)
  useEffect(() => {
    if (!api.getCampusMap) return
    let p = geoCache.get(api)
    if (!p) {
      p = api.getCampusMap().catch(() => null)
      geoCache.set(api, p)
    }
    let active = true
    void p.then((g) => active && setGeo(g))
    return () => {
      active = false
    }
  }, [api])
  return geo
}

type Projection = { proj: (pt: MapPoint) => MapPoint; point: (id: string) => MapPoint | undefined; route: (a: string, b: string) => MapPoint[] | undefined }

function projection(geo: CampusMapData): Projection {
  const pts: MapPoint[] = [...geo.places.map((p) => p.point), ...geo.routes.flatMap((r) => r.path)]
  const pad = 40
  let x0 = Math.min(...pts.map((p) => p[0])) - pad
  let x1 = Math.max(...pts.map((p) => p[0])) + pad
  let y0 = Math.min(...pts.map((p) => p[1])) - pad
  let y1 = Math.max(...pts.map((p) => p[1])) + pad
  // Dopasuj wycinek do proporcji płótna (100 × 72), rozszerzając krótszy bok symetrycznie.
  const want = W / H
  if ((x1 - x0) / (y1 - y0) > want) {
    const h = (x1 - x0) / want
    const c = (y0 + y1) / 2
    y0 = c - h / 2
    y1 = c + h / 2
  } else {
    const w = (y1 - y0) * want
    const c = (x0 + x1) / 2
    x0 = c - w / 2
    x1 = c + w / 2
  }
  const k = W / (x1 - x0)
  const proj = ([x, y]: MapPoint): MapPoint => [(x - x0) * k, (y - y0) * k]
  const byId = new Map(geo.places.map((p) => [p.id, p.point]))
  const routes = new Map(geo.routes.map((r) => [`${r.from}>${r.to}`, r.path]))
  return {
    proj,
    point: (id) => byId.get(id),
    route: (a, b) => routes.get(`${a}>${b}`) ?? routes.get(`${b}>${a}`)?.slice().reverse(),
  }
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
  const geo = useCampusGeo()
  const g = geo ? projection(geo) : null
  /** Pozycja punktu w układzie 100 × 72: z prawdziwej mapy, a gdy jej brak, ze schematu. */
  const pos = (p: Place): MapPoint => {
    const pt = g?.point(p.id)
    return pt ? g!.proj(pt) : [X(p), Y(p)]
  }
  const left = (p: Place) => `${(pos(p)[0] / W) * 100}%`
  const top = (p: Place) => `${(pos(p)[1] / H) * 100}%`
  /** Linia trasy: na mapie odcinki A* wokół budynków, na schemacie odcinki 45°/90°. */
  const linePath = (stops: Place[]) => {
    const u = uniqueStops(stops)
    if (!g) return path(u)
    const out: MapPoint[] = []
    for (let i = 0; i < u.length; i++) {
      if (i === 0) {
        out.push(pos(u[0]))
        continue
      }
      const seg = g.route(u[i - 1].id, u[i].id)
      if (seg) out.push(...seg.map(g.proj))
      else out.push(pos(u[i]))
    }
    return out.map(([x, y], i) => `${i ? 'L' : 'M'} ${x.toFixed(2)} ${y.toFixed(2)}`).join(' ')
  }

  return (
    <figure className={`cmap${g ? ' cmap--geo' : ''}`}>
      <p className="visually-hidden">{summary}</p>
      <div className="cmap__canvas" aria-hidden="true">
        <svg className="cmap__svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" focusable="false">
          <defs>
            <pattern id={gridId} width="4" height="4" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="0.32" className="cmap__grid-dot" />
            </pattern>
          </defs>
          {g && geo ? (
            // Budynki z mapy kampusu (dziedzińce jako otwory). Trasy omijają je, więc linie biegną między nimi.
            geo.buildings.map((b) => (
              <path
                key={b.id}
                className="cmap__building"
                fillRule="evenodd"
                d={[b.polygon, ...b.holes]
                  .map((ring) => ring.map(g.proj).map(([x, y], i) => `${i ? 'L' : 'M'} ${x.toFixed(2)} ${y.toFixed(2)}`).join(' ') + ' Z')
                  .join(' ')}
              />
            ))
          ) : (
            <rect width={W} height={H} fill={`url(#${gridId})`} />
          )}
          {lines
            .filter((l) => l.variant === 'base')
            .map((l, i) => (
              <path key={`b${i}`} d={linePath(l.stops)} className="cmap__line cmap__line--base" pathLength={1} />
            ))}
          {lines
            .filter((l) => l.variant !== 'base')
            .map((l, i) => (
              <g key={`r${i}`} className={`cmap__route cmap__route--${l.mode.toLowerCase()}`}>
                <path d={linePath(l.stops)} className="cmap__casing" />
                <path d={linePath(l.stops)} className="cmap__line" pathLength={1} style={{ animationDelay: `${i * 180}ms` }} />
              </g>
            ))}
        </svg>

        {/* Pusty schemat pokazuje nazwy publicznych punktów, żeby było widać, po czym silnik układa trasy. */}
        {background.map((p) =>
          empty ? (
            <span
              key={p.id}
              className={`cmap__marker cmap__marker--place ${pos(p)[0] > 52 ? 'cmap__marker--flip' : ''}`}
              style={{ left: left(p), top: top(p) }}
            >
              <span className="cmap__dot" />
              <span className="cmap__label">{p.label}</span>
            </span>
          ) : (
            <span key={p.id} className="cmap__point" style={{ left: left(p), top: top(p) }} title={p.label} />
          ),
        )}

        {shown.map((m) => {
          // Punkty w tym samym miejscu (np. ksero na parterze AEiI i hol AEiI) jako jeden znacznik z jednym podpisem.
          const here = pos(m.place)
          const same = shown.filter((o) => Math.hypot(pos(o.place)[0] - here[0], pos(o.place)[1] - here[1]) < 0.6)
          // Rysuje tylko najważniejszy znacznik z grupy (przy remisie pierwszy).
          const lead = same.reduce((a, b) => (RANK[b.kind] > RANK[a.kind] ? b : a))
          if (lead !== m) return null
          const label = same.map((o) => o.place.label).join(', ')
          const right = here[0] > 52
          return (
            <span
              key={m.place.id}
              className={`cmap__marker cmap__marker--${m.kind} ${right ? 'cmap__marker--flip' : ''}`}
              style={{ left: left(m.place), top: top(m.place) }}
            >
              <span className="cmap__dot">
                <span className="cmap__num">{num(m.place.id)}</span>
              </span>
              <span className="cmap__label">{label}</span>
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
      {geo ? <figcaption className="cmap__credit">Mapa: {geo.attribution}. Minuty to szacunek (marsz 80 m/min).</figcaption> : null}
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
