import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ApiProvider } from '../../api/ApiContext.tsx'
import { createFixtureApi } from '../../api/fixtureApi.ts'
import type { CampusMapData, Place } from '../../api/types.ts'
import { PreferencesProvider } from '../../app/preferences.tsx'
import { CampusMap } from './CampusMap.tsx'

const PLACES: Place[] = [
  { id: 'akademik', label: 'Akademik', x: 10, y: 72 },
  { id: 'ksero', label: 'Ksero', x: 36, y: 38 },
  { id: 'wydzial', label: 'Wydział', x: 90, y: 24 },
]

function renderMap(stops: Place[] = PLACES) {
  const api = createFixtureApi({ delayMs: 0 })
  return render(
    <PreferencesProvider>
      <ApiProvider api={api}>
        <CampusMap
          places={PLACES}
          lines={[{ mode: 'ALONG', stops }]}
          markers={stops.map((place) => ({ place, kind: 'stop' }))}
          summary="Schemat kampusu"
        />
      </ApiProvider>
    </PreferencesProvider>,
  )
}

function mockCanvasRect(el: HTMLElement) {
  Object.defineProperty(el, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({ left: 0, top: 0, width: 500, height: 360, right: 500, bottom: 360, x: 0, y: 0, toJSON: () => {} }),
  })
}

describe('CampusMap — przesuwanie i zoom', () => {
  it('przyciski +, − i Wyśrodkuj zmieniają zoom, viewBox SVG oraz blokują skrajne wartości', () => {
    const { container } = renderMap()
    const canvas = container.querySelector('.cmap__canvas') as HTMLElement
    const svg = container.querySelector('.cmap__svg') as SVGSVGElement

    expect(canvas).toHaveAttribute('data-zoom', '1.00')
    expect(screen.queryByRole('button', { name: 'Wyśrodkuj mapę' })).not.toBeInTheDocument()

    // Przybliżenie
    fireEvent.click(screen.getByRole('button', { name: 'Przybliż mapę' }))
    expect(canvas).toHaveAttribute('data-zoom', '1.40')
    expect(svg.getAttribute('viewBox')).not.toBe('0.000 0.000 100.000 72.000')
    const resetBtn = screen.getByRole('button', { name: 'Wyśrodkuj mapę' })
    expect(resetBtn).toBeInTheDocument()

    // Reset wraca do 1.00
    fireEvent.click(resetBtn)
    expect(canvas).toHaveAttribute('data-zoom', '1.00')
    expect(canvas).toHaveAttribute('data-pan', '0.0,0.0')
    expect(screen.queryByRole('button', { name: 'Wyśrodkuj mapę' })).not.toBeInTheDocument()

    // Oddalenie zatrzymuje się na dolnym limicie i wyłącza przycisk
    const zoomOut = screen.getByRole('button', { name: 'Oddal mapę' })
    fireEvent.click(zoomOut)
    expect(canvas).toHaveAttribute('data-zoom', '0.85')
    expect(zoomOut).toBeDisabled()
  })

  it('przeciąganie przesuwa mapę w granicach kampusu, a kółko i dwuklik przybliżają', () => {
    const { container } = renderMap()
    const canvas = container.querySelector('.cmap__canvas') as HTMLElement
    mockCanvasRect(canvas)

    // Przeciągnięcie o 100px w prawo (20 jednostek z W=100) i 36px w dół (7.2 jednostek z H=72)
    fireEvent.pointerDown(canvas, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 200, clientY: 150 })
    expect(canvas.classList.contains('cmap__canvas--dragging')).toBe(true)
    fireEvent.pointerMove(canvas, { pointerId: 1, pointerType: 'mouse', clientX: 300, clientY: 186 })
    fireEvent.pointerUp(canvas, { pointerId: 1, pointerType: 'mouse', clientX: 300, clientY: 186 })
    expect(canvas.classList.contains('cmap__canvas--dragging')).toBe(false)
    expect(canvas).toHaveAttribute('data-pan', '20.0,7.2')

    // Ekstremalne przeciągnięcie zatrzymuje się na granicach (nie ucieka poza kampus)
    fireEvent.pointerDown(canvas, { pointerId: 2, pointerType: 'mouse', button: 0, clientX: 200, clientY: 150 })
    fireEvent.pointerMove(canvas, { pointerId: 2, pointerType: 'mouse', clientX: 5000, clientY: 5000 })
    fireEvent.pointerUp(canvas, { pointerId: 2, pointerType: 'mouse', clientX: 5000, clientY: 5000 })
    expect(canvas).toHaveAttribute('data-pan', '50.0,36.0')

    // Kółko myszy przybliża
    fireEvent.click(screen.getByRole('button', { name: 'Wyśrodkuj mapę' }))
    fireEvent.wheel(canvas, { deltaY: -100, clientX: 250, clientY: 180 })
    expect(Number(canvas.getAttribute('data-zoom'))).toBeGreaterThan(1)

    // Dwuklik przybliża dalej
    const afterWheel = Number(canvas.getAttribute('data-zoom'))
    fireEvent.doubleClick(canvas, { clientX: 250, clientY: 180 })
    expect(Number(canvas.getAttribute('data-zoom'))).toBeGreaterThan(afterWheel)
  })

  it('zmiana trasy automatycznie resetuje kamerę do domyślnego kadru', () => {
    const api = createFixtureApi({ delayMs: 0 })
    const { container, rerender } = render(
      <PreferencesProvider>
        <ApiProvider api={api}>
          <CampusMap
            places={PLACES}
            lines={[{ mode: 'ALONG', stops: [PLACES[0], PLACES[1]] }]}
            markers={[
              { place: PLACES[0], kind: 'stop' },
              { place: PLACES[1], kind: 'stop' },
            ]}
            summary="Trasa 1"
          />
        </ApiProvider>
      </PreferencesProvider>,
    )
    const canvas = container.querySelector('.cmap__canvas') as HTMLElement
    fireEvent.click(screen.getByRole('button', { name: 'Przybliż mapę' }))
    expect(canvas).toHaveAttribute('data-zoom', '1.40')

    rerender(
      <PreferencesProvider>
        <ApiProvider api={api}>
          <CampusMap
            places={PLACES}
            lines={[{ mode: 'ALONG', stops: PLACES }]}
            markers={PLACES.map((place) => ({ place, kind: 'stop' }))}
            summary="Trasa 2"
          />
        </ApiProvider>
      </PreferencesProvider>,
    )
    expect(canvas).toHaveAttribute('data-zoom', '1.00')
    expect(canvas).toHaveAttribute('data-pan', '0.0,0.0')
  })

  it('z danymi GET /api/map uruchamia się w 3D z bryłami GUGiK, pozwala obracać i przełączać 3D/2D', async () => {
    const geoMap: CampusMapData = {
      width: 400,
      height: 400,
      attribution: 'Test GUGiK LoD1',
      buildings: [
        {
          id: 'aeii',
          name: 'Wydział AEiI',
          address: 'Akademicka 16',
          polygon: [
            [120, 120],
            [180, 120],
            [180, 180],
            [120, 180],
          ],
          holes: [],
          heightM: 22,
          maxHeightM: 22,
          heightSource: 'gugik_lod1',
          parts: [],
        },
        {
          id: 'flat',
          name: null,
          address: null,
          polygon: [
            [220, 220],
            [250, 220],
            [250, 250],
            [220, 250],
          ],
          holes: [],
          heightM: null,
          maxHeightM: null,
          heightSource: null,
          parts: [],
        },
      ],
      places: [
        { id: 'akademik', label: 'Akademik', point: [140, 260], buildingId: null },
        { id: 'ksero', label: 'Ksero', point: [150, 150], buildingId: 'aeii' },
      ],
      routes: [
        {
          from: 'akademik',
          to: 'ksero',
          minutes: 2,
          path: [
            [140, 260],
            [140, 200],
            [150, 150],
          ],
        },
      ],
    }

    const api = { ...createFixtureApi({ delayMs: 0 }), getCampusMap: async () => geoMap }
    const { container } = render(
      <PreferencesProvider>
        <ApiProvider api={api}>
          <CampusMap
            places={PLACES.slice(0, 2)}
            lines={[{ mode: 'ALONG', stops: PLACES.slice(0, 2) }]}
            markers={PLACES.slice(0, 2).map((place) => ({ place, kind: 'stop' }))}
            summary="Mapa kampusu 3D"
          />
        </ApiProvider>
      </PreferencesProvider>,
    )

    const canvas = container.querySelector('.cmap__canvas') as HTMLElement
    await waitFor(() => expect(canvas).toHaveAttribute('data-view', '3d'))
    expect(canvas).toHaveAttribute('data-yaw', '-24')
    expect(container.querySelectorAll('.cmap__wall').length).toBe(2)
    expect(container.querySelectorAll('.cmap__roof').length).toBe(1)
    expect(container.querySelector('.cmap__ground-grid')).toBeTruthy()
    expect(container.querySelectorAll('.cmap__pin-stem').length).toBe(2)

    // Obrót w prawo o 30° i reset
    fireEvent.click(screen.getByRole('button', { name: 'Obróć mapę w prawo' }))
    expect(canvas).toHaveAttribute('data-yaw', '6')
    fireEvent.click(screen.getByRole('button', { name: 'Wyśrodkuj mapę' }))
    expect(canvas).toHaveAttribute('data-yaw', '-24')

    // Przełączenie 3D → 2D usuwa ściany 3D i chowa przyciski obrotu
    fireEvent.click(screen.getByRole('button', { name: '3D, przełącz na mapę 2D' }))
    expect(canvas).toHaveAttribute('data-view', '2d')
    expect(canvas).toHaveAttribute('data-yaw', '0')
    expect(container.querySelectorAll('.cmap__wall').length).toBe(0)
    expect(screen.queryByRole('button', { name: 'Obróć mapę w prawo' })).not.toBeInTheDocument()

    // Powrót do 3D
    fireEvent.click(screen.getByRole('button', { name: '2D, przełącz na mapę 3D' }))
    expect(canvas).toHaveAttribute('data-view', '3d')
    expect(container.querySelectorAll('.cmap__wall').length).toBe(2)
  })

  it('kliknięcie w budynek na mapie 3D wywołuje onSelectPlace, a przeciągnięcie go nie wyzwala', async () => {
    const geoMap: CampusMapData = {
      width: 400,
      height: 400,
      attribution: 'Test GUGiK LoD1',
      buildings: [
        {
          id: 'B11',
          name: 'Wydział Architektury',
          address: null,
          polygon: [
            [120, 120],
            [180, 120],
            [180, 180],
            [120, 180],
          ],
          holes: [],
          heightM: 16,
          maxHeightM: 16,
          heightSource: 'gugik',
          parts: [],
        },
      ],
      places: [{ id: 'b11', label: 'Wydział Architektury', point: [150, 190], buildingId: 'B11' }],
      routes: [],
    }
    const picked: string[] = []
    const api = { ...createFixtureApi({ delayMs: 0 }), getCampusMap: async () => geoMap }
    const b11Place: Place = { id: 'b11', label: 'Wydział Architektury', x: 37.5, y: 47.5 }
    const { container } = render(
      <PreferencesProvider>
        <ApiProvider api={api}>
          <CampusMap places={[b11Place]} onSelectPlace={(id) => picked.push(id)} summary="Wybór budynku" />
        </ApiProvider>
      </PreferencesProvider>,
    )

    const canvas = container.querySelector('.cmap__canvas') as HTMLElement
    mockCanvasRect(canvas)
    await waitFor(() => expect(container.querySelector('[data-bid="B11"]')).toBeTruthy())
    const roof = container.querySelector('[data-bid="B11"] .cmap__roof') as Element

    // Zwykłe kliknięcie (ruch < 5px) wybiera budynek nawet gdy pointerup trafia w canvas (jak przy setPointerCapture w przeglądarce)
    fireEvent.pointerDown(roof, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 120, clientY: 120 })
    fireEvent.pointerUp(canvas, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 121, clientY: 121 })
    expect(picked).toEqual(['b11'])

    // Przeciągnięcie (pan) NIE wywołuje onSelectPlace
    fireEvent.pointerDown(roof, { pointerId: 2, pointerType: 'mouse', button: 0, clientX: 120, clientY: 120 })
    fireEvent.pointerMove(roof, { pointerId: 2, pointerType: 'mouse', clientX: 180, clientY: 140 })
    fireEvent.pointerUp(roof, { pointerId: 2, pointerType: 'mouse', button: 0, clientX: 180, clientY: 140 })
    expect(picked).toEqual(['b11'])
  })
})
