import { useEffect, useId, useRef, useState } from 'react'
import { useApi } from '../../api/ApiContext.tsx'
import type { CampusMapData, MapPoint, Mode, Place } from '../../api/types.ts'
import { centroid, shortBuildingName } from './campusLabels.ts'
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

/**
 * Wycinek mapy: wokół `focus` (przystanki i trasa ekranu) z marginesem i minimalnym rozmiarem 260 m,
 * a gdy nic nie jest zaznaczone, cały obszar punktów i tras.
 */
function projection(geo: CampusMapData, focus: MapPoint[] = []): Projection {
  const pts: MapPoint[] = focus.length ? focus : [...geo.places.map((p) => p.point), ...geo.routes.flatMap((r) => r.path)]
  const pad = focus.length ? 70 : 40
  const minSpan = focus.length ? 260 : 0
  let x0 = Math.min(...pts.map((p) => p[0])) - pad
  let x1 = Math.max(...pts.map((p) => p[0])) + pad
  let y0 = Math.min(...pts.map((p) => p[1])) - pad
  let y1 = Math.max(...pts.map((p) => p[1])) + pad
  if (x1 - x0 < minSpan) {
    const c = (x0 + x1) / 2
    x0 = c - minSpan / 2
    x1 = c + minSpan / 2
  }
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

/** Punkty, na które mapa się przybliża: znaczniki i trasy ekranu (w metrach). */
function focusOf(geo: CampusMapData, lines: MapLine[], markers: MapMarker[]): MapPoint[] {
  const byId = new Map(geo.places.map((p) => [p.id, p.point]))
  const routes = new Map(geo.routes.map((r) => [`${r.from}>${r.to}`, r.path]))
  const out: MapPoint[] = []
  for (const m of markers) {
    const p = byId.get(m.place.id)
    if (p) out.push(p)
  }
  for (const l of lines) {
    const u = uniqueStops(l.stops)
    for (let i = 0; i < u.length; i++) {
      const p = byId.get(u[i].id)
      if (p) out.push(p)
      if (i) out.push(...(routes.get(`${u[i - 1].id}>${u[i].id}`) ?? routes.get(`${u[i].id}>${u[i - 1].id}`) ?? []))
    }
  }
  return out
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
  const g = geo ? projection(geo, focusOf(geo, lines, markers)) : null
  // Szerokość mapy na ekranie: podpisy mają stały rozmiar w px, więc ich miejsce w układzie 100 × 72 zależy od niej.
  const canvasRef = useRef<HTMLDivElement>(null)
  const [canvasPx, setCanvasPx] = useState(480)
  useEffect(() => {
    const el = canvasRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setCanvasPx(e.contentRect.width || 480))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const unit = W / canvasPx // jednostek mapy na 1 px
  /** Pozycja punktu w układzie 100 × 72: z prawdziwej mapy, a gdy jej brak, ze schematu. */
  const pos = (p: Place): MapPoint => {
    const pt = g?.point(p.id)
    return pt ? g!.proj(pt) : [X(p), Y(p)]
  }
  const left = (p: Place) => `${(pos(p)[0] / W) * 100}%`
  const top = (p: Place) => `${(pos(p)[1] / H) * 100}%`
  /** Trasa w metrach: odcinki A* z backendu między kolejnymi przystankami (liczy silnik, nie UI). */
  const routeMeters = (stops: Place[]): MapPoint[] => {
    if (!g) return []
    const u = uniqueStops(stops)
    const out: MapPoint[] = []
    for (let i = 0; i < u.length; i++) {
      const here = g.point(u[i].id)
      if (i === 0) {
        if (here) out.push(here)
        continue
      }
      const seg = g.route(u[i - 1].id, u[i].id)
      if (seg) out.push(...seg)
      else if (here) out.push(here)
    }
    return out
  }
  /** Linia trasy: na mapie odcinki A* wokół budynków, na schemacie odcinki 45°/90°. */
  const linePath = (stops: Place[]) => {
    if (!g) return path(uniqueStops(stops))
    return routeMeters(stops)
      .map(g.proj)
      .map(([x, y], i) => `${i ? 'L' : 'M'} ${x.toFixed(2)} ${y.toFixed(2)}`)
      .join(' ')
  }
  /**
   * Podpisy budynków na mapie: te z przystankami i te, obok których biegnie trasa (do 70 m), najwyżej 6,
   * żeby mapa była czytelna. Krótka nazwa na mapie, pełna z adresem po najechaniu.
   */
  const buildingLabels = (() => {
    if (!geo || !g) return []
    const route = lines.filter((l) => l.variant !== 'base').flatMap((l) => routeMeters(l.stops))
    const marked = new Set(
      (empty ? places : shown.map((m) => m.place)).map((p) => geo.places.find((q) => q.id === p.id)?.buildingId).filter(Boolean),
    )
    return geo.buildings
      .filter((b) => b.name)
      .map((b) => {
        const c = centroid(b.polygon)
        const d = route.length ? Math.min(...route.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]))) : Infinity
        return { b, c, d, stop: marked.has(b.id) }
      })
      .filter((x) => x.stop || x.d < 70)
      .sort((a, b) => (a.stop === b.stop ? a.d - b.d : a.stop ? -1 : 1))
      .reduce<{ b: (typeof geo.buildings)[number]; c: MapPoint; box: [number, number, number, number] }[]>((kept, x) => {
        // Bez nakładania: przybliżony prostokąt podpisu w układzie 100 × 72 (ok. 1,2 jednostki na znak, 3,6 wysokości).
        // Podpis kolidujący z innym albo ze znacznikiem przystanku pomijamy; nazwa jest wtedy w podpowiedzi.
        if (kept.length >= 6) return kept
        const [cx, cy] = g.proj(x.c)
        // ok. 6,3 px na znak przy 11 px + 12 px odstępów; wysokość 16 px; odstęp od znacznika 14 px
        const w = (shortBuildingName(x.b.name!).length * 6.3 + 12) * unit
        const hh = 8 * unit
        const mr = 14 * unit
        const hits = (bx: [number, number, number, number], o: [number, number, number, number]) =>
          bx[0] < o[2] && bx[2] > o[0] && bx[1] < o[3] && bx[3] > o[1]
        // Kolejne miejsca na podpis: środek budynku, pod nim, nad nim, obok; pierwsze wolne i mieszczące się na mapie.
        for (const [dx, dy] of [[0, 0], [0, hh * 2.6], [0, -hh * 2.6], [w / 2 + mr, 0], [-(w / 2 + mr), 0]]) {
          const box: [number, number, number, number] = [cx + dx - w / 2, cy + dy - hh, cx + dx + w / 2, cy + dy + hh]
          if (box[0] < 0 || box[2] > W || box[1] < 0 || box[3] > H) continue
          const nearStop = shown.some((m) => {
            const [mx, my] = pos(m.place)
            return hits(box, [mx - mr, my - mr, mx + mr, my + mr])
          })
          if (nearStop || kept.some((k) => hits(box, k.box))) continue
          return [...kept, { b: x.b, c: x.c, box }]
        }
        return kept
      }, [])
  })()
  const [tip, setTip] = useState<{ x: number; y: number; w: number; name: string; address: string | null } | null>(null)
  /** Podpowiedź z nazwą i adresem budynku pod kursorem (tylko mysz; nazwy przystanków są też na liście kroków). */
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!geo) return
    const id = (e.target as Element).closest?.('[data-bid]')?.getAttribute('data-bid')
    const b = id ? geo.buildings.find((x) => x.id === id) : undefined
    if (!b?.name) return setTip(null)
    const r = e.currentTarget.getBoundingClientRect()
    setTip({ x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, name: b.name, address: b.address })
  }

  return (
    <figure className={`cmap${g ? ' cmap--geo' : ''}`}>
      <p className="visually-hidden">{summary}</p>
      <div ref={canvasRef} className="cmap__canvas" aria-hidden="true" onPointerMove={geo ? onPointerMove : undefined} onPointerLeave={() => setTip(null)}>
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
                data-bid={b.id}
                className={`cmap__building${b.name ? ' cmap__building--named' : ''}`}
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

        {g
          ? buildingLabels.map(({ b, box }) => {
              const x = (box[0] + box[2]) / 2
              const y = (box[1] + box[3]) / 2
              return (
                <span key={b.id} className="cmap__bname" style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` }}>
                  {shortBuildingName(b.name!)}
                </span>
              )
            })
          : null}
        {tip ? (
          <span className={`cmap__tip${tip.x > tip.w * 0.55 ? ' cmap__tip--left' : ''}${tip.y < 70 ? ' cmap__tip--below' : ''}`} style={{ left: tip.x, top: tip.y }}>
            <strong>{tip.name}</strong>
            {tip.address ? <span>{tip.address}</span> : null}
          </span>
        ) : null}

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
