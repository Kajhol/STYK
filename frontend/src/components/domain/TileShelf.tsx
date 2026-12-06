import { useId, useRef, type ReactNode } from 'react'
import { Icon } from '../ui/index.ts'
import './ActivityTile.css'

/**
 * Półka kafli przewijana w bok (jak „Co i tak dziś robisz?”): kilka kafli na ekranie zamiast długiej listy.
 * Przewija się palcem, kółkiem, klawiaturą (Tab po kaflach) albo strzałkami; przy reduced motion bez animacji.
 */
export function TileShelf({
  title,
  count,
  lead,
  action,
  level = 2,
  wide,
  children,
}: {
  title: string
  count?: number
  lead?: ReactNode
  action?: ReactNode
  level?: 2 | 3
  /** Szersze karty (np. okienka fuzji z formularzem). */
  wide?: boolean
  children: ReactNode
}) {
  const id = useId()
  const rail = useRef<HTMLUListElement>(null)
  const H = level === 2 ? 'h2' : 'h3'
  const scroll = (dir: 1 | -1) => {
    const el = rail.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: reduce ? 'auto' : 'smooth' })
  }
  return (
    <section className={wide ? 'tshelf tshelf--wide' : 'tshelf'} aria-labelledby={id}>
      <div className="tshelf__head">
        <div className="tshelf__titles">
          <H id={id} className="tshelf__title">
            {title}
            {count !== undefined ? (
              <span className="tshelf__count" aria-hidden="true">
                {count}
              </span>
            ) : null}
          </H>
          {lead ? <p className="muted">{lead}</p> : null}
        </div>
        <div className="tshelf__actions">
          {action}
          <div className="tshelf__nav">
            <button type="button" className="round-btn" onClick={() => scroll(-1)} aria-label={`Przewiń „${title}” w lewo`}>
              <Icon name="back" size={20} />
            </button>
            <button type="button" className="round-btn" onClick={() => scroll(1)} aria-label={`Przewiń „${title}” w prawo`}>
              <Icon name="arrow" size={20} />
            </button>
          </div>
        </div>
      </div>
      <ul role="list" className="tshelf__rail" ref={rail}>
        {children}
      </ul>
    </section>
  )
}
