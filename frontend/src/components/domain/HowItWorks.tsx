import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { Button, Icon, LogoMark, type IconName } from '../ui/index.ts'
import './HowItWorks.css'

const KEY = 'styk-how-it-works'

/** Falowana trasa (viewBox 1000×48). Ta sama krzywa rysuje linię i prowadzi wiązki. */
const ROUTE_D = 'M0 34 C 90 34, 110 24, 166 24 S 330 6, 500 24 S 760 42, 833 24 S 950 14, 1000 14'
/** Punkt „Styk” na trasie (środek trzeciej kolumny). */
const HIT_X = 833
const DOTS = 14

type Beams = { blue: string; green: string; hitX: number; hitY: number }

/**
 * Próbkuje krzywą trasy i zwraca dwie ścieżki w pikselach kontenera wiązek: niebieską od lewej do „Styku”
 * i zieloną od prawej do „Styku” (odwróconą), do CSS offset-path. Liczone na nowo przy zmianie szerokości.
 */
function beamPaths(path: SVGPathElement, width: number, height: number): Beams {
  const total = path.getTotalLength()
  const sx = width / 1000
  const sy = height / 48
  const pts: { x: number; y: number }[] = []
  for (let i = 0; i <= 120; i++) {
    const p = path.getPointAtLength((total * i) / 120)
    pts.push({ x: p.x * sx, y: p.y * sy })
  }
  const fmt = (list: { x: number; y: number }[]) =>
    `path("M ${list.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L ')}")`
  const hitPx = HIT_X * sx
  const left = pts.filter((p) => p.x <= hitPx)
  const right = pts.filter((p) => p.x >= hitPx).reverse()
  const hit = left[left.length - 1] ?? { x: hitPx, y: height / 2 }
  return { blue: fmt(left), green: fmt(right), hitX: hit.x, hitY: hit.y }
}

function useBeams() {
  const routeRef = useRef<HTMLDivElement>(null)
  const pathRef = useRef<SVGPathElement>(null)
  const [beams, setBeams] = useState<Beams>()
  useEffect(() => {
    const host = routeRef.current?.querySelector<HTMLElement>('.howto__beams')
    const path = pathRef.current
    if (!host || !path || typeof path.getTotalLength !== 'function') return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce) return
    const update = () => {
      const r = host.getBoundingClientRect()
      if (r.width > 0) setBeams(beamPaths(path, r.width, r.height))
    }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(update)
    ro.observe(host)
    return () => ro.disconnect()
  }, [])
  return { routeRef, pathRef, beams }
}

function read(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(KEY) === 'hidden'
  } catch {
    return false
  }
}
function write(hidden: boolean) {
  try {
    if (hidden) window.localStorage.setItem(KEY, 'hidden')
    else window.localStorage.removeItem(KEY)
  } catch {
    // tryb prywatny bez storage: działa do odświeżenia strony
  }
}

/** Trzy przystanki jak na mapie kampusu: przedmiot z półki, numer przystanku, jedno zdanie. */
const STOPS: { title: string; text: string; art: 'plan' | 'meet' | 'styk' }[] = [
  { title: 'Robisz coś i tak', text: 'Wrzucasz, gdzie idziesz albo co robisz, i ile minut możesz dorzucić.', art: 'plan' },
  { title: 'Ktoś się podpina', text: 'Dobieramy prośby innych, które zmieszczą się w tych minutach: zakupy, podrzucenie czegoś na wydział, wspólna nauka.', art: 'meet' },
  { title: 'Styk', text: 'Oboje klikacie „tak” i gotowe.', art: 'styk' },
]

const TABS: { to: string; label: string; icon: IconName; text: string }[] = [
  { to: '/radar', label: 'Moje sprawy', icon: 'radar', text: 'co robisz i o co prosisz' },
  { to: '/fuzje', label: 'Okazje', icon: 'match', text: 'dołącz albo potwierdź' },
  { to: '/powtorka', label: 'Jeszcze raz', icon: 'swap', text: 'z kim chętnie znowu' },
  { to: '/projekty', label: 'Projekty', icon: 'project', text: 'ekipa do projektu' },
]

/**
 * Jednorazowa podpowiedź „Jak działa STYK” na Starcie: trzy kroki i co jest w zakładkach.
 * Po „Rozumiem” zostaje mała pigułka, która otwiera ją ponownie. Wybór zapamiętuje przeglądarka.
 */
export function HowItWorks() {
  const [hidden, setHidden] = useState(read)
  const { routeRef, pathRef, beams } = useBeams()
  const toggle = (next: boolean) => {
    write(next)
    setHidden(next)
  }
  if (hidden) {
    return (
      <div className="howto-reopen">
        <button type="button" className="howto-reopen__btn" onClick={() => toggle(false)}>
          <Icon name="potential" size={15} /> Jak działa STYK?
        </button>
      </div>
    )
  }
  return (
    <section className="howto" aria-labelledby="howto-title">
      <div className="howto__head">
        <h2 id="howto-title">
          Idziesz i tak. <span className="howto__accent">Zabierz coś po drodze.</span>
        </h2>
        <Button variant="secondary" className="btn--glass-dark" onClick={() => toggle(true)}>
          Rozumiem
        </Button>
      </div>
      <div className="howto__route" ref={routeRef}>
        <svg className="howto__line" viewBox="0 0 1000 48" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id="howto-route" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" className="howto__stop-blue" />
              <stop offset="0.7" className="howto__stop-mix" />
              <stop offset="0.86" className="howto__stop-green" />
            </linearGradient>
          </defs>
          <path ref={pathRef} className="howto__line-go" d={ROUTE_D} />
        </svg>
        {/* Fuzja: niebieska wiązka z lewej i zielona z prawej zderzają się w punkcie „Styk” */}
        <div
          className={beams ? 'howto__beams howto__beams--ready' : 'howto__beams'}
          aria-hidden="true"
          style={
            beams
              ? ({ '--path-blue': beams.blue, '--path-green': beams.green, '--hit-x': `${beams.hitX}px`, '--hit-y': `${beams.hitY}px` } as CSSProperties)
              : undefined
          }
        >
          {beams
            ? (['blue', 'green'] as const).flatMap((side) =>
                Array.from({ length: DOTS }, (_, k) => (
                  <span key={`${side}-${k}`} className={`howto__dot howto__dot--${side}`} style={{ '--k': k } as CSSProperties} />
                )),
              )
            : null}
          <span className="howto__burst" />
          <span className="howto__shock" />
        </div>
        <ol className="howto__stops">
          {STOPS.map((s, i) => (
            <li key={s.title} className={`howto__stop howto__stop--${s.art}`} style={{ '--i': i } as CSSProperties}>
              <span className="howto__art" aria-hidden="true">
                {s.art === 'styk' ? <LogoMark size={72} className="howto__mark" /> : null}
              </span>
              <span className="howto__pin" aria-hidden="true">
                {i + 1}
              </span>
              <span className="howto__copy">
                <strong>{s.title}</strong>
                <span>{s.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <ul role="list" className="howto__tabs" aria-label="Gdzie co jest">
        {TABS.map((t) => (
          <li key={t.to}>
            <Link to={t.to} className="howto__tab">
              <Icon name={t.icon} size={16} />
              <strong>{t.label}</strong>
              <span>{t.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
