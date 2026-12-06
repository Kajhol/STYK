import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { createFluid, cssColor, type Fluid } from './fluid.ts'
import './FluidAura.css'

/** Dolna krawędź pasa nagłówka bieżącego ekranu (px od góry dokumentu); 0, gdy ekran nie ma pasa. */
function bandBottom(): number {
  const head = document.querySelector<HTMLElement>('.page > .page-head')
  if (!head) return 0
  const r = head.getBoundingClientRect()
  // „Twój dzień”: pas kończy się w połowie paska akcji (tak jak .start__head::before)
  const inset = head.classList.contains('start__head') ? 44 : 0
  return Math.max(0, r.bottom + window.scrollY - inset)
}

/**
 * Płyn w tle pasa nagłówka, reaguje na mysz i dotyk. Jedno płótno w szkielecie aplikacji: przy zmianie ekranu
 * płyn płynie dalej, płótno dopasowuje wysokość do pasa. Dekoracja (aria-hidden). Bez WebGL2 albo przy
 * prefers-reduced-motion nic nie rysuje i zostaje aura z CSS (onActive(false)).
 */
export function FluidAura({ onActive }: { onActive: (active: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const fluid = useRef<Fluid | null>(null)
  const [height, setHeight] = useState(0)
  const { pathname } = useLocation()

  // Start i sprzątanie symulacji.
  useEffect(() => {
    const el = canvas.current
    // Środowisko bez potrzebnych API (np. testy w jsdom, stare przeglądarki): zostaje aura CSS.
    if (typeof window.matchMedia !== 'function' || typeof ResizeObserver === 'undefined' || typeof IntersectionObserver === 'undefined') {
      onActive(false)
      return
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let f: Fluid | null = null
    const start = () => {
      if (f || reduce.matches || !el) return
      try {
        f = createFluid(el, { band: cssColor('--band'), along: cssColor('--along'), together: cssColor('--together') })
      } catch {
        f = null
      }
      fluid.current = f
      onActive(Boolean(f))
    }
    const stop = () => {
      f?.destroy()
      f = null
      fluid.current = null
      onActive(false)
    }
    const onReduce = () => (reduce.matches ? stop() : start())
    start()
    reduce.addEventListener('change', onReduce)
    return () => {
      reduce.removeEventListener('change', onReduce)
      stop()
    }
  }, [onActive])

  // Wysokość płótna = dolna krawędź pasa; śledzi zmiany układu (wczytane dane, zmiana rozmiaru okna, nowy ekran).
  useEffect(() => {
    const measure = () => setHeight(bandBottom())
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    const main = document.getElementById('main')
    if (main) ro.observe(main)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [pathname])

  useEffect(() => {
    const f = fluid.current
    if (!f) return
    f.resize()
    // Koła z logo: średnica jak w CSS (--aura-d = min(760px, 130vw)), środek w połowie nagłówka ekranu.
    const w = canvas.current?.clientWidth || window.innerWidth
    const head = document.querySelector<HTMLElement>('.page > .page-head')
    const r = head?.getBoundingClientRect()
    const centerY = r ? r.top + window.scrollY + r.height / 2 : height / 2
    f.setLayout(Math.min(760, 1.3 * w), centerY)
  }, [height])

  // Mysz / palec: tylko nad pasem. Płótno nie przechwytuje kliknięć (pointer-events: none).
  useEffect(() => {
    let last: { x: number; y: number } | null = null
    const onMove = (e: PointerEvent) => {
      const el = canvas.current
      const f = fluid.current
      if (!el || !f) return
      const r = el.getBoundingClientRect()
      const x = e.clientX - r.left
      const y = e.clientY - r.top
      if (x < 0 || y < 0 || x > r.width || y > r.height) {
        last = null
        return
      }
      if (last) f.pointer(x, y, x - last.x, y - last.y)
      last = { x, y }
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  // Pauza, gdy karta jest w tle albo pas zniknął z ekranu (oszczędza baterię).
  useEffect(() => {
    const el = canvas.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    let visible = true
    const update = () => fluid.current?.setRunning(visible && !document.hidden)
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      update()
    })
    io.observe(el)
    document.addEventListener('visibilitychange', update)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  return (
    <canvas
      ref={canvas}
      className="fluid-aura"
      data-active={height > 0 ? 'true' : undefined}
      style={{ height }}
      aria-hidden="true"
    />
  )
}
