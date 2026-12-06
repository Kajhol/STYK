import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useApi } from '../../api/ApiContext.tsx'
import type { CampusMapData, MapPoint, Mode, Place } from '../../api/types.ts'
import { buildCampusMasses, buildGroundGrid, buildTerrainPaths, createCampusProjector } from './campus3d.ts'
import { centroid, shortBuildingName } from './campusLabels.ts'
import './CampusMap.css'

/**
 * Mapa / schemat kampusu (§8): wynik silnika w widoku 3D (bryły GUGiK LoD1 + trasa A*) lub 2D,
 * z płynnym przesuwaniem (pan), przybliżaniem (zoom) i obrotem (orbit).
 * W trybie atrapy (brak GET /api/map) pokazuje schemat 45°/90°.
 * Płótno jest dekoracją wizualną (aria-hidden); czytnik dostaje zdanie podsumowania i listę kroków,
 * a kontrolki widoku (3D/2D, obrót, zoom, reset) są w pełni dostępne z klawiatury.
 */

export type MapLine = { mode: Mode; stops: Place[]; variant?: 'route' | 'base' }
export type MapMarkerKind = 'stop' | 'extra' | 'together' | 'need' | 'outside'
export type MapMarker = { place: Place; kind: MapMarkerKind }

type Camera = { zoom: number; panX: number; panY: number }
type Bounds = { minX: number; maxX: number; minY: number; maxY: number }

const W = 100
const H = 72
const MIN_ZOOM_GEO = 0.25
const MIN_ZOOM_SCHEMATIC = 0.85
const MAX_ZOOM = 5
const ZOOM_STEP = 1.4
const DEFAULT_YAW_3D = -24
const DEFAULT_PITCH_3D = 48
const ROTATE_STEP_DEG = 30
const DEFAULT_CAM: Camera = { zoom: 1, panX: 0, panY: 0 }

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

/* ===== Prawdziwa mapa kampusu (GET /api/map) ===== */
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

function clampCamera(next: Camera, minZoom: number, bounds: Bounds): Camera {
  const zoom = Math.min(MAX_ZOOM, Math.max(minZoom, next.zoom))
  const minPanX = (W / 2 - bounds.maxX) * zoom
  const maxPanX = (W / 2 - bounds.minX) * zoom
  const minPanY = (H / 2 - bounds.maxY) * zoom
  const maxPanY = (H / 2 - bounds.minY) * zoom
  return {
    zoom,
    panX: Math.min(maxPanX, Math.max(minPanX, next.panX)),
    panY: Math.min(maxPanY, Math.max(minPanY, next.panY)),
  }
}

const RANK: Record<MapMarkerKind, number> = { outside: 0, need: 1, together: 2, stop: 3, extra: 4 }

export function CampusMap({
  places = [],
  lines = [],
  markers = [],
  summary,
  emptyHint,
  onSelectPlace,
  selectHint,
  desktopPanX = 0,
}: {
  /** Wszystkie publiczne punkty kampusu (tło schematu). */
  places?: Place[]
  lines?: MapLine[]
  markers?: MapMarker[]
  /** Jedno zdanie dla czytnika ekranu: co pokazuje schemat. */
  summary: string
  /** Napis na pustym schemacie, gdy nie ma żadnej trasy ani punktu. */
  emptyHint?: string
  /** Opcjonalny wybór punktu / budynku kliknięciem bezpośrednio na mapie (np. w formularzu planu lub potrzeby). */
  onSelectPlace?: (placeId: string) => void
  /** Podpowiedź pod mapą, gdy włączony jest wybór kliknięciem. */
  selectHint?: string
  /** Opcjonalne przesunięcie kadru w prawo na szerokiej mapie (np. gdy po lewej pływa arkusz formularza). */
  desktopPanX?: number
}) {
  // Jeden znacznik na punkt: wygrywa ważniejszy (dodatkowy przystanek > przystanek > reszta).
  const byPlace = new Map<string, MapMarker>()
  for (const m of markers) {
    const prev = byPlace.get(m.place.id)
    if (!prev || RANK[m.kind] > RANK[prev.kind]) byPlace.set(m.place.id, m)
  }
  const shown = [...byPlace.values()]
  // Numery w kolejności trasy (pierwsza linia nie-bazowa), potem pozostałe znaczniki.
  const route = lines.find((l) => l.variant !== 'base')
  const order: string[] = []
  for (const p of route ? uniqueStops(route.stops) : []) if (!order.includes(p.id) && byPlace.has(p.id)) order.push(p.id)
  for (const m of shown) if (!order.includes(m.place.id)) order.push(m.place.id)
  const num = (id: string) => order.indexOf(id) + 1
  const background = places.filter((p) => !byPlace.has(p.id))
  const empty = lines.length === 0 && shown.length === 0
  const gridId = `cmap-grid-${useId().replace(/:/g, '')}`
  const geo = useCampusGeo()

  // Widok 3D domyślnie dla mapy kampusu z API (bryły GUGiK LoD1); przełączalny na płaski 2D.
  const [is3DMode, setIs3DMode] = useState(true)
  const [yawDeg, setYawDeg] = useState(DEFAULT_YAW_3D)
  const active3D = Boolean(geo && is3DMode)
  // Dotyk (telefon, tablet): instrukcja gestów zamiast myszy i klawisza Shift.
  const coarsePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true
  const effectiveYaw = active3D ? yawDeg : 0
  const effectivePitch = active3D ? DEFAULT_PITCH_3D : 0

  // Klucz kadru: przy zmianie przystanków lub trasy kamera wraca do widoku domyślnego.
  const focusKey = `${lines.map((l) => `${l.variant ?? 'route'}:${l.stops.map((s) => s.id).join(',')}`).join('|')}::${shown
    .map((m) => m.place.id)
    .sort()
    .join(',')}`

  // Projekcja 2D/3D dopasowana do punktów ekranu
  const geoHelpers = useMemo(() => {
    if (!geo) return null
    const focus = focusOf(geo, lines, markers)
    const fallbackPoints = [...geo.places.map((p) => p.point), ...geo.routes.flatMap((r) => r.path)]
    const projector = createCampusProjector({
      focus,
      fallbackPoints,
      width: W,
      height: H,
      yawDeg: effectiveYaw,
      pitchDeg: effectivePitch,
    })
    const placeById = new Map(geo.places.map((p) => [p.id, p]))
    const buildingById = new Map(geo.buildings.map((b) => [b.id, b]))
    const routes = new Map(geo.routes.map((r) => [`${r.from}>${r.to}`, r.path]))
    const placesByBuilding = new Map<string, string[]>()
    for (const p of geo.places) {
      if (!p.buildingId) continue
      const list = placesByBuilding.get(p.buildingId) ?? []
      list.push(p.id)
      placesByBuilding.set(p.buildingId, list)
    }
    return {
      projector,
      place: (id: string) => placeById.get(id),
      point: (id: string) => placeById.get(id)?.point,
      building: (id: string) => buildingById.get(id),
      placesForBuilding: (bid: string) => placesByBuilding.get(bid) ?? [],
      route: (a: string, b: string) => routes.get(`${a}>${b}`) ?? routes.get(`${b}>${a}`)?.slice().reverse(),
    }
  }, [geo, focusKey, effectiveYaw, effectivePitch]) // eslint-disable-line react-hooks/exhaustive-deps

  // Granice kampusu w układzie bazowym 100 × 72 (nie pozwala przesunąć mapy poza kampus).
  const bounds = useMemo<Bounds>(() => {
    if (!geo || !geoHelpers) return { minX: 0, maxX: W, minY: 0, maxY: H }
    const { project } = geoHelpers.projector
    let minX = 0
    let maxX = W
    let minY = 0
    let maxY = H
    for (const p of geo.places) {
      const [px, py] = project(p.point[0], p.point[1], 0)
      if (px < minX) minX = px
      if (px > maxX) maxX = px
      if (py < minY) minY = py
      if (py > maxY) maxY = py
    }
    for (const b of geo.buildings) {
      const topZ = active3D ? (b.maxHeightM ?? b.heightM ?? 0) : 0
      for (const pt of b.polygon) {
        const [px, py] = project(pt[0], pt[1], 0)
        const [, ty] = project(pt[0], pt[1], topZ)
        if (px < minX) minX = px
        if (px > maxX) maxX = px
        if (py < minY) minY = py
        if (ty < minY) minY = ty
        if (py > maxY) maxY = py
      }
    }
    return { minX, maxX, minY, maxY }
  }, [geo, geoHelpers, active3D])

  // Memoizowane bryły 3D (lub płaskie obrysy w 2D) i siatka podłoża: pan/zoom zmieniają tylko SVG viewBox (płynne 60 fps).
  const masses = useMemo(() => {
    if (!geo || !geoHelpers) return []
    return buildCampusMasses(geo.buildings, geoHelpers.projector)
  }, [geo, geoHelpers])

  const groundGridD = useMemo(() => {
    if (!geo || !geoHelpers || !active3D) return ''
    return buildGroundGrid(geo.width, geo.height, 50, geoHelpers.projector)
  }, [geo, geoHelpers, active3D])

  const terrainPaths = useMemo(() => {
    if (!geo?.terrain || !geoHelpers) return null
    return buildTerrainPaths(geo.terrain, geoHelpers.projector)
  }, [geo, geoHelpers])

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

  const activePanX = canvasPx >= 860 ? desktopPanX : 0
  const baseCam = useMemo<Camera>(
    () => (activePanX ? { zoom: 0.88, panX: activePanX, panY: 0 } : DEFAULT_CAM),
    [activePanX],
  )
  const camKey = `${focusKey}::${activePanX}`

  const minZoom = geoHelpers ? MIN_ZOOM_GEO : MIN_ZOOM_SCHEMATIC
  const [camState, setCamState] = useState<{ key: string; cam: Camera }>({ key: camKey, cam: baseCam })
  const cam = camState.key === camKey ? camState.cam : baseCam
  const isRotated = active3D && Math.abs(((yawDeg - DEFAULT_YAW_3D + 540) % 360) - 180) > 0.5
  const isMoved =
    Math.abs(cam.zoom - baseCam.zoom) > 0.01 ||
    Math.abs(cam.panX - baseCam.panX) > 0.1 ||
    Math.abs(cam.panY - baseCam.panY) > 0.1 ||
    isRotated

  const updateCam = useCallback(
    (fn: (prev: Camera) => Camera) => {
      setCamState((state) => {
        const current = state.key === camKey ? state.cam : baseCam
        return { key: camKey, cam: clampCamera(fn(current), minZoom, bounds) }
      })
    },
    [camKey, baseCam, minZoom, bounds],
  )

  const zoomAt = useCallback(
    (factor: number, mx = W / 2, my = H / 2) => {
      updateCam((prev) => {
        const nextZoom = Math.min(MAX_ZOOM, Math.max(minZoom, prev.zoom * factor))
        const ratio = nextZoom / prev.zoom
        return {
          zoom: nextZoom,
          panX: (mx - W / 2) * (1 - ratio) + prev.panX * ratio,
          panY: (my - H / 2) * (1 - ratio) + prev.panY * ratio,
        }
      })
    },
    [updateCam, minZoom],
  )

  const resetCam = useCallback(() => {
    setCamState({ key: camKey, cam: baseCam })
    setYawDeg(DEFAULT_YAW_3D)
  }, [camKey, baseCam])

  const rotateBy = useCallback((deltaDeg: number) => {
    setYawDeg((y) => {
      const next = (y + deltaDeg) % 360
      return next > 180 ? next - 360 : next <= -180 ? next + 360 : next
    })
  }, [])

  // Zoom kółkiem myszy / gładzikiem w stronę kursora (non-passive, żeby strona nie skakała podczas zoomu).
  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const mx = ((e.clientX - rect.left) / rect.width) * W
      const my = ((e.clientY - rect.top) / rect.height) * H
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY
      const factor = Math.exp(-Math.max(-120, Math.min(120, dy)) * 0.0035)
      zoomAt(factor, mx, my)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  const unit = W / canvasPx // jednostek widoku na 1 px

  /** Rzutuje punkt z bazowego układu 100 × 72 na aktualny kadr kamery (pan + zoom). */
  const toView = ([bx, by]: MapPoint): MapPoint => [
    (bx - W / 2) * cam.zoom + W / 2 + cam.panX,
    (by - H / 2) * cam.zoom + H / 2 + cam.panY,
  ]

  /** Wysokość szpilki przystanku w 3D (nad budynkiem przystanku, żeby numer nigdy nie ginął za bryłą). */
  const pinHeightOf = (placeId: string): number => {
    if (!active3D || !geoHelpers) return 0
    const gp = geoHelpers.place(placeId)
    const b = gp?.buildingId ? geoHelpers.building(gp.buildingId) : undefined
    const bh = b?.maxHeightM ?? b?.heightM ?? 0
    return Math.max(12, bh + 6)
  }

  /** Pozycja punktu na ziemi (z = 0) w bazowym układzie 100 × 72. */
  const baseGroundPos = (p: Place): MapPoint => {
    const pt = geoHelpers?.point(p.id)
    return pt ? geoHelpers!.projector.project(pt[0], pt[1], 0) : [X(p), Y(p)]
  }

  /** Pozycja punktu (opcjonalnie na wysokości z) w aktualnym widoku 100 × 72. */
  const posAt = (p: Place, z = 0): MapPoint => {
    const pt = geoHelpers?.point(p.id)
    const base: MapPoint = pt ? geoHelpers!.projector.project(pt[0], pt[1], z) : [X(p), Y(p)]
    return toView(base)
  }

  const pos = (p: Place): MapPoint => posAt(p, 0)
  const markerPos = (p: Place): MapPoint => posAt(p, pinHeightOf(p.id))

  /** Trasa w metrach: odcinki A* z backendu między kolejnymi przystankami (liczy silnik, nie UI). */
  const routeMeters = (stops: Place[]): MapPoint[] => {
    if (!geoHelpers) return []
    const u = uniqueStops(stops)
    const out: MapPoint[] = []
    for (let i = 0; i < u.length; i++) {
      const here = geoHelpers.point(u[i].id)
      if (i === 0) {
        if (here) out.push(here)
        continue
      }
      const seg = geoHelpers.route(u[i - 1].id, u[i].id)
      if (seg) out.push(...seg)
      else if (here) out.push(here)
    }
    return out
  }

  /** Linia trasy w bazowych współrzędnych 100 × 72 (kamera działa przez SVG viewBox). */
  const linePath = (stops: Place[], z = 0) => {
    if (!geoHelpers) return path(uniqueStops(stops))
    return routeMeters(stops)
      .map(([x, y]) => geoHelpers.projector.project(x, y, z))
      .map(([x, y], i) => `${i ? 'L' : 'M'} ${x.toFixed(2)} ${y.toFixed(2)}`)
      .join(' ')
  }

  // Okno SVG viewBox dokładnie odpowiadające transformacji toView().
  const vw = W / cam.zoom
  const vh = H / cam.zoom
  const vx = W / 2 - (W / 2 + cam.panX) / cam.zoom
  const vy = H / 2 - (H / 2 + cam.panY) / cam.zoom

  // Grupowanie nakładających się przystanków (np. ksero na parterze AEiI i hol AEiI jako jeden znacznik).
  const groupedMarkers = (() => {
    const out: { lead: MapMarker; label: string; groundBase: MapPoint; pinBase: MapPoint; pinView: MapPoint }[] = []
    for (const m of shown) {
      const here = pos(m.place)
      const same = shown.filter((o) => Math.hypot(pos(o.place)[0] - here[0], pos(o.place)[1] - here[1]) < 0.6 * cam.zoom)
      const lead = same.reduce((a, b) => (RANK[b.kind] > RANK[a.kind] ? b : a))
      if (lead !== m) continue
      const pinZ = pinHeightOf(m.place.id)
      const pt = geoHelpers?.point(m.place.id)
      const groundBase = baseGroundPos(m.place)
      const pinBase: MapPoint = pt ? geoHelpers!.projector.project(pt[0], pt[1], pinZ) : groundBase
      out.push({
        lead: m,
        label: same.map((o) => o.place.label).join(', '),
        groundBase,
        pinBase,
        pinView: toView(pinBase),
      })
    }
    return out
  })()

  /**
   * Podpisy budynków na mapie: w 3D osadzone nad dachem budynku; przy przybliżeniu odsłaniają
   * kolejne nazwy widocznych budynków (bez nakładania).
   */
  const buildingLabels = (() => {
    if (!geo || !geoHelpers) return []
    const routePts = lines.filter((l) => l.variant !== 'base').flatMap((l) => routeMeters(l.stops))
    const marked = new Set(
      (empty ? places : shown.map((m) => m.place)).map((p) => geo.places.find((q) => q.id === p.id)?.buildingId).filter(Boolean),
    )
    const maxLabels = Math.min(18, Math.round(6 * Math.max(1, cam.zoom)))
    const showAllInView = cam.zoom >= 1.35 || isMoved
    return geo.buildings
      .filter((b) => b.name)
      .map((b) => {
        const c = centroid(b.polygon)
        const roofZ = active3D ? (b.heightM ?? 0) : 0
        const v = toView(geoHelpers.projector.project(c[0], c[1], roofZ))
        const d = routePts.length ? Math.min(...routePts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]))) : Infinity
        return { b, v, d, stop: marked.has(b.id) }
      })
      .filter((x) => {
        if (x.v[0] < -4 || x.v[0] > W + 4 || x.v[1] < -4 || x.v[1] > H + 4) return false
        return x.stop || x.d < 70 || showAllInView
      })
      .sort((a, b) => (a.stop === b.stop ? a.d - b.d : a.stop ? -1 : 1))
      .reduce<{ b: (typeof geo.buildings)[number]; box: [number, number, number, number] }[]>((kept, x) => {
        if (kept.length >= maxLabels) return kept
        const [cx, cy] = x.v
        const w = (shortBuildingName(x.b.name!).length * 6.3 + 12) * unit
        const hh = 8 * unit
        const mr = 14 * unit
        const hits = (bx: [number, number, number, number], o: [number, number, number, number]) =>
          bx[0] < o[2] && bx[2] > o[0] && bx[1] < o[3] && bx[3] > o[1]
        for (const [dx, dy] of [
          [0, 0],
          [0, hh * 2.6],
          [0, -hh * 2.6],
          [w / 2 + mr, 0],
          [-(w / 2 + mr), 0],
        ]) {
          const box: [number, number, number, number] = [cx + dx - w / 2, cy + dy - hh, cx + dx + w / 2, cy + dy + hh]
          if (box[0] < 0 || box[2] > W || box[1] < 0 || box[3] > H) continue
          const nearStop = shown.some((m) => {
            const [mx, my] = markerPos(m.place)
            const [gx, gy] = pos(m.place)
            const anchorR = 10 * unit
            return (
              hits(box, [mx - mr, my - mr, mx + mr, my + mr]) ||
              hits(box, [gx - anchorR, gy - anchorR, gx + anchorR, gy + anchorR])
            )
          })
          if (nearStop || kept.some((k) => hits(box, k.box))) continue
          return [...kept, { b: x.b, box }]
        }
        return kept
      }, [])
  })()

  // ===== Przeciąganie myszą / palcem, pinch-to-zoom, obrót (Shift+drag / PPM) i klik w budynek =====
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const downPosRef = useRef<{ x: number; y: number; pointerId: number; placeId: string | null } | null>(null)
  const orbitModeRef = useRef(false)
  const [dragging, setDragging] = useState(false)
  const [hoveredBid, setHoveredBid] = useState<string | null>(null)
  const [tip, setTip] = useState<{
    x: number
    y: number
    w: number
    name: string
    address: string | null
    heightM: number | null
    action: string | null
  } | null>(null)

  const availablePlaceIds = new Set(places.map((p) => p.id))
  /** Zwraca ID wybieralnego miejsca powiązanego z budynkiem na mapie (preferuje główne wejście budynku). */
  const placeForBuilding = (bid: string): string | null => {
    if (!geoHelpers) return null
    const all = geoHelpers.placesForBuilding(bid)
    const allowed = availablePlaceIds.size > 0 ? all.filter((id) => availablePlaceIds.has(id)) : all
    if (allowed.length === 0) return null
    return allowed.find((id) => id === bid.toLowerCase()) ?? allowed.find((id) => id === 'wydzial') ?? allowed[0]
  }

  const selectedBuildingIds = new Set(
    shown
      .map((m) => geoHelpers?.place(m.place.id)?.buildingId)
      .filter((bid): bid is string => Boolean(bid)),
  )

  const resolveClickedPlace = (target: EventTarget | null): string | null => {
    const el = target instanceof Element ? target : null
    if (!el) return null
    const pid = el.closest?.('[data-pid]')?.getAttribute('data-pid')
    if (pid) return pid
    const bid = el.closest?.('[data-bid]')?.getAttribute('data-bid')
    return bid ? placeForBuilding(bid) : null
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const isRight = e.pointerType === 'mouse' && e.button === 2
    if (e.pointerType === 'mouse' && e.button !== 0 && !isRight) return
    orbitModeRef.current = active3D && (isRight || e.shiftKey)
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointersRef.current.size === 1 && !orbitModeRef.current && (!isRight || e.pointerType !== 'mouse')) {
      // Zapamiętujemy kliknięty budynek/punkt już na pointerdown, bo setPointerCapture przekierowuje target pointerup na .cmap__canvas.
      downPosRef.current = {
        x: e.clientX,
        y: e.clientY,
        pointerId: e.pointerId,
        placeId: onSelectPlace ? resolveClickedPlace(e.target) : null,
      }
    } else {
      downPosRef.current = null
    }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setDragging(true)
    setTip(null)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = pointersRef.current
    if (active.has(e.pointerId)) {
      const rect = e.currentTarget.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const prev = active.get(e.pointerId)!

      if (active.size === 1) {
        const dxPx = e.clientX - prev.x
        const dyPx = e.clientY - prev.y
        active.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (orbitModeRef.current && active3D) {
          if (dxPx !== 0) rotateBy(dxPx * 0.35)
          return
        }
        const dx = (dxPx / rect.width) * W
        const dy = (dyPx / rect.height) * H
        if (dx !== 0 || dy !== 0) {
          updateCam((c) => ({ ...c, panX: c.panX + dx, panY: c.panY + dy }))
        }
        return
      }

      if (active.size === 2) {
        const others = [...active.entries()].filter(([id]) => id !== e.pointerId)
        const other = others[0][1]
        const prevDist = Math.hypot(prev.x - other.x, prev.y - other.y)
        const prevMidX = (prev.x + other.x) / 2
        const prevMidY = (prev.y + other.y) / 2

        active.set(e.pointerId, { x: e.clientX, y: e.clientY })

        const nextDist = Math.hypot(e.clientX - other.x, e.clientY - other.y)
        const nextMidX = (e.clientX + other.x) / 2
        const nextMidY = (e.clientY + other.y) / 2
        const mx = ((nextMidX - rect.left) / rect.width) * W
        const my = ((nextMidY - rect.top) / rect.height) * H
        const panDx = ((nextMidX - prevMidX) / rect.width) * W
        const panDy = ((nextMidY - prevMidY) / rect.height) * H
        const factor = prevDist > 4 ? nextDist / prevDist : 1

        updateCam((c) => {
          const nextZoom = Math.min(MAX_ZOOM, Math.max(minZoom, c.zoom * factor))
          const ratio = nextZoom / c.zoom
          return {
            zoom: nextZoom,
            panX: (mx - W / 2) * (1 - ratio) + c.panX * ratio + panDx,
            panY: (my - H / 2) * (1 - ratio) + c.panY * ratio + panDy,
          }
        })
        return
      }
      return
    }

    // Podpowiedź z nazwą, adresem i wysokością budynku (lub punktu OSM) pod kursorem (tylko hover bez przeciągania).
    if (!geo) return
    const pid = (e.target as Element).closest?.('[data-pid]')?.getAttribute('data-pid') ?? null
    if (pid) {
      setHoveredBid(null)
      const p = places.find((x) => x.id === pid)
      if (!p) return setTip(null)
      const r = e.currentTarget.getBoundingClientRect()
      setTip({
        x: e.clientX - r.left,
        y: e.clientY - r.top,
        w: r.width,
        name: p.label,
        address: null,
        heightM: null,
        action: onSelectPlace ? (byPlace.has(pid) ? 'Wybrane miejsce — kliknij, aby zmienić' : 'Kliknij, aby wybrać') : null,
      })
      return
    }
    const id = (e.target as Element).closest?.('[data-bid]')?.getAttribute('data-bid') ?? null
    setHoveredBid(id)
    const b = id ? geo.buildings.find((x) => x.id === id) : undefined
    if (!b?.name) return setTip(null)
    const r = e.currentTarget.getBoundingClientRect()
    const mappedPid = onSelectPlace && id ? placeForBuilding(id) : null
    const selectedHere = mappedPid ? byPlace.has(mappedPid) : false
    setTip({
      x: e.clientX - r.left,
      y: e.clientY - r.top,
      w: r.width,
      name: b.name,
      address: b.address,
      heightM: b.maxHeightM ?? b.heightM ?? null,
      action: mappedPid ? (selectedHere ? 'Wybrane miejsce — kliknij, aby przełączyć' : 'Kliknij, aby wybrać') : null,
    })
  }

  const endPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return
    const down = downPosRef.current
    const wasClick =
      e.type === 'pointerup' &&
      down !== null &&
      down.pointerId === e.pointerId &&
      Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5
    pointersRef.current.delete(e.pointerId)
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId)
    } catch {
      // brak aktywnego capture
    }
    if (pointersRef.current.size === 0) {
      orbitModeRef.current = false
      downPosRef.current = null
      setDragging(false)
    }
    if (wasClick && onSelectPlace && down.placeId) {
      onSelectPlace(down.placeId)
    }
  }

  const onDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    if (cam.zoom >= MAX_ZOOM - 0.2) {
      resetCam()
      return
    }
    const mx = ((e.clientX - rect.left) / rect.width) * W
    const my = ((e.clientY - rect.top) / rect.height) * H
    zoomAt(1.6, mx, my)
  }

  const baseLines = lines.filter((l) => l.variant === 'base')
  const mainLines = lines.filter((l) => l.variant !== 'base')

  return (
    <figure className={`cmap${geoHelpers ? ' cmap--geo' : ''}${active3D ? ' cmap--3d' : ''}`}>
      <p className="visually-hidden">{summary}</p>
      <div className="cmap__stage">
        <div
          ref={canvasRef}
          className={`cmap__canvas${dragging ? ' cmap__canvas--dragging' : ''}`}
          style={{ '--map-stroke-scale': Math.pow(cam.zoom, 0.65).toFixed(3) } as React.CSSProperties}
          data-view={active3D ? '3d' : '2d'}
          data-yaw={Math.round(effectiveYaw)}
          data-zoom={cam.zoom.toFixed(2)}
          data-pan={`${cam.panX.toFixed(1)},${cam.panY.toFixed(1)}`}
          aria-hidden="true"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onPointerLeave={() => {
            setTip(null)
            setHoveredBid(null)
          }}
          onContextMenu={(e) => {
            if (active3D) e.preventDefault()
          }}
          onDoubleClick={onDoubleClick}
        >
          <svg
            className="cmap__svg"
            viewBox={`${vx.toFixed(3)} ${vy.toFixed(3)} ${vw.toFixed(3)} ${vh.toFixed(3)}`}
            preserveAspectRatio="xMidYMid meet"
            focusable="false"
          >
            <defs>
              <pattern id={gridId} width="4" height="4" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="0.32" className="cmap__grid-dot" />
              </pattern>
            </defs>

            {!geoHelpers ? (
              <rect x={vx - W} y={vy - H} width={vw + W * 2} height={vh + H * 2} fill={`url(#${gridId})`} />
            ) : null}

            {/* Warstwa 0 (3D): delikatna siatka terenu 50 m podkreślająca perspektywę i obrót */}
            {groundGridD ? <path d={groundGridD} className="cmap__ground-grid" /> : null}

            {/* Warstwa 0b: kontekst terenu kampusu (Park Chrobrego, boiska, Kłodnica, ulice z podpisami, granica Politechniki) */}
            {terrainPaths ? (
              <g className="cmap__terrain">
                {terrainPaths.parksD ? <path d={terrainPaths.parksD} className="cmap__park" /> : null}
                {terrainPaths.pitchesD ? <path d={terrainPaths.pitchesD} className="cmap__pitch" /> : null}
                {terrainPaths.waterPolysD ? <path d={terrainPaths.waterPolysD} className="cmap__water" /> : null}
                {terrainPaths.waterLinesD ? <path d={terrainPaths.waterLinesD} className="cmap__water-line" /> : null}
                {terrainPaths.roadsMinorD ? <path d={terrainPaths.roadsMinorD} className="cmap__road-minor" /> : null}
                {terrainPaths.roadsMajorD ? (
                  <>
                    <path d={terrainPaths.roadsMajorD} className="cmap__road-casing" />
                    <path d={terrainPaths.roadsMajorD} className="cmap__road-major" />
                  </>
                ) : null}
                {terrainPaths.boundaryD ? <path d={terrainPaths.boundaryD} className="cmap__boundary" /> : null}
                {terrainPaths.streetLabels.map((lbl) => (
                  <text
                    key={lbl.key}
                    x={lbl.x.toFixed(1)}
                    y={lbl.y.toFixed(1)}
                    transform={`rotate(${lbl.angleDeg.toFixed(1)} ${lbl.x.toFixed(1)} ${lbl.y.toFixed(1)})`}
                    className="cmap__street-label"
                  >
                    {lbl.name}
                  </text>
                ))}
              </g>
            ) : null}

            {/* Warstwa 1: delikatne cienie rzucane na ziemię pod bryłami 3D */}
            {active3D ? (
              <g className="cmap__shadows">
                {masses.map((m) => (m.shadowD ? <path key={`sh-${m.key}`} d={m.shadowD} className="cmap__shadow" fillRule="evenodd" /> : null))}
              </g>
            ) : null}

            {/* Warstwa 2: trasa na poziomie ulicy (A* omijająca budynki) */}
            {baseLines.map((l, i) => (
              <path key={`b${i}`} d={linePath(l.stops, 0)} className="cmap__line cmap__line--base" pathLength={1} />
            ))}
            {mainLines.map((l, i) => (
              <g key={`r${i}`} className={`cmap__route cmap__route--${l.mode.toLowerCase()}`}>
                <path d={linePath(l.stops, 0)} className="cmap__casing" />
                <path d={linePath(l.stops, 0)} className="cmap__line" pathLength={1} style={{ animationDelay: `${i * 180}ms` }} />
              </g>
            ))}

            {/* Warstwa 3: bryły budynków 3D (posortowane od tyłu do przodu) albo płaskie obrysy 2D */}
            {geoHelpers
              ? masses.map((m) => {
                  const pickable = Boolean(onSelectPlace && placeForBuilding(m.buildingId))
                  const selected = selectedBuildingIds.has(m.buildingId)
                  return (
                    <g
                      key={m.key}
                      data-bid={m.buildingId}
                      className={`cmap__mass${m.named ? ' cmap__mass--named' : ''}${pickable ? ' cmap__mass--pickable' : ''}${selected ? ' cmap__mass--selected' : ''}${hoveredBid === m.buildingId ? ' cmap__mass--hover' : ''}`}
                    >
                      {m.walls.map((w, wi) => (
                        <path key={wi} d={w.d} className={`cmap__wall cmap__wall--${w.shade}`} />
                      ))}
                      <path
                        d={m.roofD}
                        fillRule="evenodd"
                        className={active3D && m.heightM > 0.1 ? 'cmap__roof' : `cmap__building${m.named ? ' cmap__building--named' : ''}`}
                      />
                    </g>
                  )
                })
              : null}

            {/* Warstwa 4 (3D): subtelna wstęga trasy widoczna nawet tam, gdzie zasłania ją wysoki budynek z przodu */}
            {active3D
              ? mainLines.map((l, i) => (
                  <g key={`rx${i}`} className={`cmap__route cmap__route--xray cmap__route--${l.mode.toLowerCase()}`}>
                    <path d={linePath(l.stops, 0)} className="cmap__line cmap__line--xray" />
                  </g>
                ))
              : null}

            {/* Warstwa 5 (3D): pionowe szpilki łączące punkt na ulicy z unoszącym się numerem przystanku */}
            {active3D
              ? groupedMarkers.map(({ lead, groundBase, pinBase }) => (
                  <g key={`pin-${lead.place.id}`} className={`cmap__pin cmap__pin--${lead.kind}`}>
                    <line
                      x1={groundBase[0].toFixed(2)}
                      y1={groundBase[1].toFixed(2)}
                      x2={pinBase[0].toFixed(2)}
                      y2={pinBase[1].toFixed(2)}
                      className="cmap__pin-stem"
                    />
                    <circle cx={groundBase[0].toFixed(2)} cy={groundBase[1].toFixed(2)} r={1.1} className="cmap__pin-anchor" />
                  </g>
                ))
              : null}
          </svg>

          {/* Na mapie z bryłami pokazujemy kropki tylko dla punktów wolnostojących (np. sklep, paczkomat); budynki są same w sobie klikalne. */}
          {background
            .filter((p) => !geoHelpers || !geoHelpers.place(p.id)?.buildingId)
            .map((p) => {
              const pt = pos(p)
              const style = { left: `${(pt[0] / W) * 100}%`, top: `${(pt[1] / H) * 100}%` }
              return empty ? (
                <span
                  key={p.id}
                  data-pid={p.id}
                  className={`cmap__marker cmap__marker--place ${pt[0] > 52 ? 'cmap__marker--flip' : ''}${onSelectPlace ? ' cmap__point--pickable' : ''}`}
                  style={style}
                >
                  <span className="cmap__dot" />
                  <span className="cmap__label">{p.label}</span>
                </span>
              ) : (
                <span
                  key={p.id}
                  data-pid={p.id}
                  className={`cmap__point${onSelectPlace ? ' cmap__point--pickable' : ''}`}
                  style={style}
                  title={p.label}
                />
              )
            })}

          {groupedMarkers.map(({ lead, label, pinView }) => {
            const right = pinView[0] > 52
            return (
              <span
                key={lead.place.id}
                data-pid={lead.place.id}
                className={`cmap__marker cmap__marker--${lead.kind} ${right ? 'cmap__marker--flip' : ''}${onSelectPlace ? ' cmap__point--pickable' : ''}`}
                style={{ left: `${(pinView[0] / W) * 100}%`, top: `${(pinView[1] / H) * 100}%` }}
              >
                <span className="cmap__dot">
                  <span className="cmap__num">{num(lead.place.id)}</span>
                </span>
                <span className="cmap__label">{label}</span>
              </span>
            )
          })}

          {geoHelpers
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

          {tip && !dragging ? (
            <span
              className={`cmap__tip${tip.x > tip.w * 0.55 ? ' cmap__tip--left' : ''}${tip.y < 70 ? ' cmap__tip--below' : ''}`}
              style={{ left: tip.x, top: tip.y }}
            >
              <strong>{tip.name}</strong>
              {tip.address ? <span>{tip.address}</span> : null}
              {tip.heightM != null ? <span className="cmap__tip-meta">Wysokość (GUGiK): ok. {Math.round(tip.heightM)} m</span> : null}
              {tip.action ? <span className="cmap__tip-action">{tip.action}</span> : null}
            </span>
          ) : null}

          {empty && emptyHint ? <p className="cmap__empty">{emptyHint}</p> : null}
        </div>

        <div className="cmap__controls" role="group" aria-label="Sterowanie widokiem mapy">
          {geo ? (
            <button
              type="button"
              className="cmap__ctrl cmap__ctrl--mode"
              aria-label={active3D ? '3D, przełącz na mapę 2D' : '2D, przełącz na mapę 3D'}
              title={active3D ? 'Przełącz na widok 2D' : 'Przełącz na widok 3D'}
              onClick={() => setIs3DMode((v) => !v)}
            >
              {active3D ? '3D' : '2D'}
            </button>
          ) : null}
          {active3D ? (
            <>
              <button
                type="button"
                className="cmap__ctrl cmap__ctrl--rot"
                aria-label="Obróć mapę w lewo"
                title="Obróć w lewo (lub Shift+przeciągnij)"
                onClick={() => rotateBy(-ROTATE_STEP_DEG)}
              >
                ⟲
              </button>
              <button
                type="button"
                className="cmap__ctrl cmap__ctrl--rot"
                aria-label="Obróć mapę w prawo"
                title="Obróć w prawo (lub Shift+przeciągnij)"
                onClick={() => rotateBy(ROTATE_STEP_DEG)}
              >
                ⟳
              </button>
            </>
          ) : null}
          <button
            type="button"
            className="cmap__ctrl"
            aria-label="Przybliż mapę"
            title="Przybliż (+)"
            disabled={cam.zoom >= MAX_ZOOM - 0.01}
            onClick={() => zoomAt(ZOOM_STEP)}
          >
            +
          </button>
          <button
            type="button"
            className="cmap__ctrl"
            aria-label="Oddal mapę"
            title="Oddal (−)"
            disabled={cam.zoom <= minZoom + 0.01}
            onClick={() => zoomAt(1 / ZOOM_STEP)}
          >
            −
          </button>
          {isMoved ? (
            <button
              type="button"
              className="cmap__ctrl cmap__ctrl--reset"
              aria-label="Wyśrodkuj mapę"
              title="Wyśrodkuj widok"
              onClick={resetCam}
            >
              ↺
            </button>
          ) : null}
        </div>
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
      {geo ? (
        <figcaption className="cmap__credit">
          {selectHint ? <strong className="cmap__select-hint">{selectHint} </strong> : null}
          Mapa: {geo.attribution}. Minuty to szacunek (marsz 80 m/min).{' '}
          {coarsePointer
            ? `Przesuwaj palcem, przybliżaj dwoma palcami${active3D ? ', obracaj przyciskami obok mapy.' : '.'}`
            : `Przeciągnij, aby przesunąć; scroll przybliża${active3D ? '; Shift + przeciągnij obraca 3D.' : '.'}`}
        </figcaption>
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
