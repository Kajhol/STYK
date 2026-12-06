import type { CampusBuilding, CampusTerrain, MapPoint } from '../../api/types.ts'

export type ProjectedStreetLabel = {
  key: string
  name: string
  x: number
  y: number
  angleDeg: number
}

export type TerrainPaths = {
  boundaryD: string
  parksD: string
  pitchesD: string
  waterPolysD: string
  waterLinesD: string
  roadsMajorD: string
  roadsMinorD: string
  streetLabels: ProjectedStreetLabel[]
}

export type WallShade = 'light' | 'mid' | 'dark'

export type ExtrudedWall = {
  d: string
  shade: WallShade
  depth: number
}

export type ExtrudedMass = {
  key: string
  buildingId: string
  named: boolean
  heightM: number
  depth: number
  shadowD: string | null
  walls: ExtrudedWall[]
  roofD: string
}

export type Projector3D = {
  /** Rzutuje punkt (x, y, z) w metrach na bazowy układ płótna 100 × 72. */
  project: (x: number, y: number, z?: number) => MapPoint
  /** Zwraca głębię punktu w przestrzeni kamery (większa = bliżej widza). */
  depth: (x: number, y: number) => number
  /** Obraca wektor kierunku (nx, ny) do przestrzeni kamery. */
  rotateDir: (nx: number, ny: number) => MapPoint
  /** Obraca wektor kierunku z przestrzeni kamery z powrotem do układu mapy (metry). */
  unrotateDir: (rx: number, ry: number) => MapPoint
  /** Czy projekcja jest w trybie 3D (pitch > 0). */
  is3D: boolean
}

const DEG = Math.PI / 180
/** Lekkie wzmocnienie pionu w 3D, żeby bryły 10–36 m były wyraźnie czytelne jak na makiecie architektonicznej. */
const Z_EXAGGERATION = 1.25
/** Kierunek światła (górny lewy róg przestrzeni kamery), znormalizowany. */
const SUN_LEN = Math.hypot(-0.62, -0.58)
const SUN_X = -0.62 / SUN_LEN
const SUN_Y = -0.58 / SUN_LEN

/** Pole ze znakiem w układzie y-w-dół: > 0 oznacza obieg zgodny ze wskazówkami zegara (CW). */
export function signedArea(ring: MapPoint[]): number {
  let a = 0
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i]
    const [x1, y1] = ring[(i + 1) % ring.length]
    a += x0 * y1 - x1 * y0
  }
  return a / 2
}

/** Zapewnia obieg CW (dla obrysu zewnętrznego) lub CCW (dla otworu/dziedzińca). */
function normalizeRing(ring: MapPoint[], clockwise: boolean): MapPoint[] {
  if (ring.length < 3) return ring
  const area = signedArea(ring)
  const isCw = area > 0
  return isCw === clockwise ? ring : ring.slice().reverse()
}

/**
 * Tworzy projekcję 2D (pitchDeg=0, yawDeg=0) lub izometryczną 3D (np. pitchDeg=48, yawDeg=-24)
 * dopasowaną do punktów `focus` na płótnie `width × height` (100 × 72).
 */
export function createCampusProjector({
  focus,
  fallbackPoints,
  width,
  height,
  yawDeg,
  pitchDeg,
}: {
  focus: MapPoint[]
  fallbackPoints: MapPoint[]
  width: number
  height: number
  yawDeg: number
  pitchDeg: number
}): Projector3D {
  const pts = focus.length ? focus : fallbackPoints
  const is3D = pitchDeg > 0.5
  const yaw = yawDeg * DEG
  const pitch = pitchDeg * DEG
  const cosY = Math.cos(yaw)
  const sinY = Math.sin(yaw)
  const cosP = Math.cos(pitch)
  const sinP = Math.sin(pitch)

  const cx = pts.length ? (Math.min(...pts.map((p) => p[0])) + Math.max(...pts.map((p) => p[0]))) / 2 : 0
  const cy = pts.length ? (Math.min(...pts.map((p) => p[1])) + Math.max(...pts.map((p) => p[1]))) / 2 : 0

  const rot = (x: number, y: number): MapPoint => {
    const dx = x - cx
    const dy = y - cy
    return [dx * cosY - dy * sinY, dx * sinY + dy * cosY]
  }

  const rotatedFocus = pts.map(([x, y]) => {
    const [rx, ry] = rot(x, y)
    return [rx, ry * cosP] as MapPoint
  })

  const pad = focus.length ? 70 : 40
  const minSpan = focus.length ? 260 : 120
  let x0 = Math.min(...rotatedFocus.map((p) => p[0])) - pad
  let x1 = Math.max(...rotatedFocus.map((p) => p[0])) + pad
  let y0 = Math.min(...rotatedFocus.map((p) => p[1])) - pad * cosP - (is3D ? 28 : 0)
  let y1 = Math.max(...rotatedFocus.map((p) => p[1])) + pad * cosP

  if (x1 - x0 < minSpan) {
    const c = (x0 + x1) / 2
    x0 = c - minSpan / 2
    x1 = c + minSpan / 2
  }
  const want = width / height
  if ((x1 - x0) / Math.max(1, y1 - y0) > want) {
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

  const k = width / Math.max(1, x1 - x0)

  return {
    is3D,
    project(x: number, y: number, z = 0): MapPoint {
      const [rx, ry] = rot(x, y)
      const sx = (rx - x0) * k
      const sy = (ry * cosP - z * Z_EXAGGERATION * sinP - y0) * k
      return [sx, sy]
    },
    depth(x: number, y: number): number {
      return rot(x, y)[1]
    },
    rotateDir(nx: number, ny: number): MapPoint {
      return [nx * cosY - ny * sinY, nx * sinY + ny * cosY]
    },
    unrotateDir(rx: number, ry: number): MapPoint {
      return [rx * cosY + ry * sinY, -rx * sinY + ry * cosY]
    },
  }
}

/**
 * Buduje subtelną siatkę podłoża w metrach (np. co 50 m) zrzutowaną na płaszczyznę z=0,
 * dzięki której w widoku 3D od razu czuć nachylenie terenu i obrót kamery.
 */
export function buildGroundGrid(widthM: number, heightM: number, stepM: number, proj: Projector3D): string {
  if (!proj.is3D || stepM <= 0) return ''
  const pad = stepM * 4
  const xMin = -pad
  const xMax = Math.ceil((widthM + pad) / stepM) * stepM
  const yMin = -pad
  const yMax = Math.ceil((heightM + pad) / stepM) * stepM
  const segs: string[] = []
  for (let x = xMin; x <= xMax; x += stepM) {
    const [ax, ay] = proj.project(x, yMin, 0)
    const [bx, by] = proj.project(x, yMax, 0)
    segs.push(`M ${ax.toFixed(1)} ${ay.toFixed(1)} L ${bx.toFixed(1)} ${by.toFixed(1)}`)
  }
  for (let y = yMin; y <= yMax; y += stepM) {
    const [ax, ay] = proj.project(xMin, y, 0)
    const [bx, by] = proj.project(xMax, y, 0)
    segs.push(`M ${ax.toFixed(1)} ${ay.toFixed(1)} L ${bx.toFixed(1)} ${by.toFixed(1)}`)
  }
  return segs.join(' ')
}

function polylineToPath(line: MapPoint[], project: (x: number, y: number, z?: number) => MapPoint): string {
  if (line.length < 2) return ''
  return line
    .map(([x, y], i) => {
      const [sx, sy] = project(x, y, 0)
      return `${i ? 'L' : 'M'} ${sx.toFixed(1)} ${sy.toFixed(1)}`
    })
    .join(' ')
}

/** Rzutuje warstwy terenu kampusu (parki, boiska, rzeka Kłodnica, ulice, drobne etykiety ulic, granica) na z=0. */
export function buildTerrainPaths(terrain: CampusTerrain, proj: Projector3D): TerrainPaths {
  const streetLabels: ProjectedStreetLabel[] = (terrain.streetLabels ?? []).map((lbl, idx) => {
    const [ax, ay] = proj.project(lbl.a[0], lbl.a[1], 0)
    const [bx, by] = proj.project(lbl.b[0], lbl.b[1], 0)
    let angleDeg = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI
    // Zawsze czytelnie od lewej do prawej (nigdy do góry nogami po obrocie 3D).
    if (angleDeg > 90) angleDeg -= 180
    if (angleDeg < -90) angleDeg += 180
    return {
      key: `sl-${idx}`,
      name: lbl.name,
      x: (ax + bx) / 2,
      y: (ay + by) / 2,
      angleDeg,
    }
  })

  return {
    boundaryD: ringToPath(terrain.boundary, proj.project, 0),
    parksD: terrain.parks.map((r) => ringToPath(r, proj.project, 0)).join(' '),
    pitchesD: terrain.pitches.map((r) => ringToPath(r, proj.project, 0)).join(' '),
    waterPolysD: terrain.waterPolys.map((r) => ringToPath(r, proj.project, 0)).join(' '),
    waterLinesD: terrain.waterLines.map((l) => polylineToPath(l, proj.project)).join(' '),
    roadsMajorD: terrain.roadsMajor.map((l) => polylineToPath(l, proj.project)).join(' '),
    roadsMinorD: terrain.roadsMinor.map((l) => polylineToPath(l, proj.project)).join(' '),
    streetLabels,
  }
}

function ringToPath(ring: MapPoint[], project: (x: number, y: number, z?: number) => MapPoint, z: number): string {
  if (ring.length === 0) return ''
  return (
    ring
      .map(([x, y], i) => {
        const [sx, sy] = project(x, y, z)
        return `${i ? 'L' : 'M'} ${sx.toFixed(2)} ${sy.toFixed(2)}`
      })
      .join(' ') + ' Z'
  )
}

function buildWalls(ring: MapPoint[], heightM: number, proj: Projector3D, clockwise: boolean): ExtrudedWall[] {
  if (!proj.is3D || heightM <= 0.1 || ring.length < 3) return []
  const norm = normalizeRing(ring, clockwise)
  const walls: ExtrudedWall[] = []

  for (let i = 0; i < norm.length; i++) {
    const [ax, ay] = norm[i]
    const [bx, by] = norm[(i + 1) % norm.length]
    const ex = bx - ax
    const ey = by - ay
    const len = Math.hypot(ex, ey)
    if (len < 0.05) continue

    // Dla CW normalna zewnętrzna w układzie y-w-dół to (ey, -ex).
    // Dla otworu CCW ta sama formuła daje normalną skierowaną DO WNĘTRZA dziedzińca.
    const [rnx, rny] = proj.rotateDir(ey / len, -ex / len)
    // Back-face culling: rysujemy tylko ściany zwrócone w stronę kamery (rny > 0).
    if (rny <= 0.01) continue

    const dot = rnx * SUN_X + rny * SUN_Y
    const shade: WallShade = dot > 0.2 ? 'light' : dot < -0.25 ? 'dark' : 'mid'

    const [a0x, a0y] = proj.project(ax, ay, 0)
    const [b0x, b0y] = proj.project(bx, by, 0)
    const [b1x, b1y] = proj.project(bx, by, heightM)
    const [a1x, a1y] = proj.project(ax, ay, heightM)
    const midDepth = (proj.depth(ax, ay) + proj.depth(bx, by)) / 2

    walls.push({
      shade,
      depth: midDepth,
      d: `M ${a0x.toFixed(2)} ${a0y.toFixed(2)} L ${b0x.toFixed(2)} ${b0y.toFixed(2)} L ${b1x.toFixed(2)} ${b1y.toFixed(2)} L ${a1x.toFixed(2)} ${a1y.toFixed(2)} Z`,
    })
  }

  // Malujemy ściany od najdalszej do najbliższej
  walls.sort((a, b) => a.depth - b.depth)
  return walls
}

function massDepth(ring: MapPoint[], proj: Projector3D): number {
  if (ring.length === 0) return 0
  let sum = 0
  let maxD = -Infinity
  for (const [x, y] of ring) {
    const d = proj.depth(x, y)
    sum += d
    if (d > maxD) maxD = d
  }
  const avg = sum / ring.length
  return avg * 0.65 + maxD * 0.35
}

/**
 * Buduje posortowane od tyłu do przodu bryły 3D (lub płaskie obrysy w 2D) dla budynków z GET /api/map.
 * Szanuje kontrakt: brak danych o wysokości (heightM=null i puste parts) → budynek płaski (z=0, bez zgadywania).
 */
export function buildCampusMasses(buildings: CampusBuilding[], proj: Projector3D): ExtrudedMass[] {
  const masses: ExtrudedMass[] = []

  // Kierunek cienia w układzie mapy (metry): zawsze przeciwny do słońca w przestrzeni kamery (niezależnie od obrotu).
  const [shadowUnitX, shadowUnitY] = proj.unrotateDir(-SUN_X * 0.52, -SUN_Y * 0.52)

  for (const b of buildings) {
    const named = Boolean(b.name)
    const hasParts = proj.is3D && b.parts && b.parts.length > 0

    if (hasParts && b.parts) {
      b.parts.forEach((part, idx) => {
        const h = Math.max(0, part.heightM)
        const shadowShiftX = h * shadowUnitX
        const shadowShiftY = h * shadowUnitY
        const shadowRing = part.polygon.map(([x, y]): MapPoint => [x + shadowShiftX, y + shadowShiftY])
        masses.push({
          key: `${b.id}-p${idx}`,
          buildingId: b.id,
          named,
          heightM: h,
          depth: massDepth(part.polygon, proj),
          shadowD: h > 0.5 ? ringToPath(shadowRing, proj.project, 0) : null,
          walls: buildWalls(part.polygon, h, proj, true),
          roofD: ringToPath(part.polygon, proj.project, h),
        })
      })
      continue
    }

    const h = proj.is3D && b.heightM != null ? Math.max(0, b.heightM) : 0
    const shadowShiftX = h * shadowUnitX
    const shadowShiftY = h * shadowUnitY
    const shadowRings = [b.polygon, ...b.holes].map((ring) =>
      ring.map(([x, y]): MapPoint => [x + shadowShiftX, y + shadowShiftY]),
    )
    const walls = [
      ...buildWalls(b.polygon, h, proj, true),
      ...b.holes.flatMap((hole) => buildWalls(hole, h, proj, false)),
    ].sort((a, b) => a.depth - b.depth)

    masses.push({
      key: b.id,
      buildingId: b.id,
      named,
      heightM: h,
      depth: massDepth(b.polygon, proj),
      shadowD: proj.is3D && h > 0.5 ? shadowRings.map((r) => ringToPath(r, proj.project, 0)).join(' ') : null,
      walls,
      roofD: [b.polygon, ...b.holes].map((r) => ringToPath(r, proj.project, h)).join(' '),
    })
  }

  // Sortowanie malarza: najdalsze budynki najpierw, bliższe nad nimi (przy remisie niższe przed wyższymi).
  masses.sort((a, b) => (Math.abs(a.depth - b.depth) > 0.5 ? a.depth - b.depth : a.heightM - b.heightM))
  return masses
}
