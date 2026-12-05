import { describe, expect, it } from 'vitest'
import type { CampusBuilding, MapPoint } from '../../api/types.ts'
import { buildCampusMasses, buildGroundGrid, buildTerrainPaths, createCampusProjector, signedArea } from './campus3d.ts'

const SQUARE: MapPoint[] = [
  [100, 100],
  [130, 100],
  [130, 130],
  [100, 130],
]

describe('campus3d — projekcja architektoniczna 3D', () => {
  it('signedArea rozpoznaje obieg CW (> 0) i CCW (< 0) w układzie y-w-dół', () => {
    expect(signedArea(SQUARE)).toBeGreaterThan(0)
    expect(signedArea(SQUARE.slice().reverse())).toBeLessThan(0)
  })

  it('projektor 3D unosi wyższe punkty w górę ekranu, a 2D zostawia je płaskie', () => {
    const p2d = createCampusProjector({
      focus: SQUARE,
      fallbackPoints: SQUARE,
      width: 100,
      height: 72,
      yawDeg: 0,
      pitchDeg: 0,
    })
    const p3d = createCampusProjector({
      focus: SQUARE,
      fallbackPoints: SQUARE,
      width: 100,
      height: 72,
      yawDeg: -24,
      pitchDeg: 48,
    })

    expect(p2d.is3D).toBe(false)
    expect(p3d.is3D).toBe(true)

    const [x20, y20] = p2d.project(115, 115, 0)
    const [x2h, y2h] = p2d.project(115, 115, 20)
    expect(x2h).toBeCloseTo(x20, 4)
    expect(y2h).toBeCloseTo(y20, 4)

    const [x30, y30] = p3d.project(115, 115, 0)
    const [x3h, y3h] = p3d.project(115, 115, 20)
    expect(x3h).toBeCloseTo(x30, 4)
    expect(y3h).toBeLessThan(y30)

    // unrotateDir jest dokładną odwrotnością rotateDir
    const [rx, ry] = p3d.rotateDir(0.6, -0.8)
    const [ux, uy] = p3d.unrotateDir(rx, ry)
    expect(ux).toBeCloseTo(0.6, 5)
    expect(uy).toBeCloseTo(-0.8, 5)
  })

  it('buildCampusMasses wytłacza bryły GUGiK, odrzuca tylne ściany i zostawia budynki bez wysokości płaskie', () => {
    const p3d = createCampusProjector({
      focus: [
        [100, 100],
        [240, 240],
      ],
      fallbackPoints: [],
      width: 100,
      height: 72,
      yawDeg: -24,
      pitchDeg: 48,
    })

    const buildings: CampusBuilding[] = [
      {
        id: 'b-front',
        name: 'Budynek z częściami',
        address: 'Akademicka 16',
        polygon: [
          [180, 190],
          [210, 190],
          [210, 220],
          [180, 220],
        ],
        holes: [],
        heightM: 18,
        maxHeightM: 28,
        heightSource: 'gugik_lod1',
        parts: [
          {
            polygon: [
              [180, 190],
              [195, 190],
              [195, 220],
              [180, 220],
            ],
            heightM: 12,
          },
          {
            polygon: [
              [195, 190],
              [210, 190],
              [210, 220],
              [195, 220],
            ],
            heightM: 28,
          },
        ],
      },
      {
        id: 'b-back',
        name: 'Budynek z tyłu',
        address: null,
        polygon: SQUARE,
        holes: [],
        heightM: 14,
        maxHeightM: 14,
        heightSource: 'gugik_lod1',
        parts: [],
      },
      {
        id: 'b-flat',
        name: null,
        address: null,
        polygon: [
          [140, 140],
          [160, 140],
          [160, 160],
          [140, 160],
        ],
        holes: [],
        heightM: null,
        maxHeightM: null,
        heightSource: null,
        parts: [],
      },
    ]

    const masses = buildCampusMasses(buildings, p3d)
    // 2 części dla b-front + 1 dla b-back + 1 płaski b-flat = 4 bryły
    expect(masses).toHaveLength(4)

    // Kontrakt: brak wysokości (heightM: null i puste parts) → budynek płaski, zero ścian i cienia
    const flat = masses.find((m) => m.buildingId === 'b-flat')!
    expect(flat.heightM).toBe(0)
    expect(flat.walls).toHaveLength(0)
    expect(flat.shadowD).toBeNull()

    // Prostopadłościan przy yaw=-24° ma dokładnie 2 widoczne ściany (back-face culling odrzuca 2 tylne)
    const back = masses.find((m) => m.buildingId === 'b-back')!
    expect(back.walls).toHaveLength(2)
    expect(back.shadowD).toBeTruthy()

    // Sortowanie malarza: budynek z tyłu rysowany przed budynkiem z przodu
    const backIdx = masses.findIndex((m) => m.buildingId === 'b-back')
    const frontIdx = masses.findIndex((m) => m.buildingId === 'b-front')
    expect(backIdx).toBeLessThan(frontIdx)
  })

  it('buildGroundGrid zwraca ścieżkę siatki tylko w 3D', () => {
    const p2d = createCampusProjector({ focus: SQUARE, fallbackPoints: SQUARE, width: 100, height: 72, yawDeg: 0, pitchDeg: 0 })
    const p3d = createCampusProjector({ focus: SQUARE, fallbackPoints: SQUARE, width: 100, height: 72, yawDeg: -24, pitchDeg: 48 })

    expect(buildGroundGrid(200, 200, 50, p2d)).toBe('')
    expect(buildGroundGrid(200, 200, 50, p3d)).toContain('M ')
  })

  it('buildTerrainPaths rzutuje parki, wodę, drogi i granicę kampusu na ścieżki SVG', () => {
    const p3d = createCampusProjector({ focus: SQUARE, fallbackPoints: SQUARE, width: 100, height: 72, yawDeg: -24, pitchDeg: 48 })
    const paths = buildTerrainPaths(
      {
        boundary: SQUARE,
        parks: [SQUARE],
        pitches: [],
        waterPolys: [SQUARE],
        waterLines: [[[100, 100], [130, 130]]],
        roadsMajor: [[[100, 110], [130, 110]]],
        roadsMinor: [],
      },
      p3d,
    )
    expect(paths.boundaryD).toContain('Z')
    expect(paths.parksD).toContain('Z')
    expect(paths.waterPolysD).toContain('Z')
    expect(paths.waterLinesD).toContain('M ')
    expect(paths.roadsMajorD).toContain('M ')
    expect(paths.pitchesD).toBe('')
  })
})
