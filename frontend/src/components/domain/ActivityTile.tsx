import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { time } from '../../api/format.ts'
import type { Mode } from '../../api/types.ts'
import { Icon } from '../ui/index.ts'
import { presetImage } from './presetArt.ts'
import './ActivityTile.css'

/**
 * Kafel czynności (plan, potrzeba, fuzja): odcień trybu, duże zdjęcie przedmiotu jak na półce „Co i tak dziś
 * robisz?”, wyraźna godzina i odpowiedź silnika. Cały kafel jest linkiem. Plan bez presetu dostaje znak trybu,
 * potrzeba bez pasującego planu neutralny przerywany krąg (nie zgadujemy zdjęcia).
 */
export function ActivityTile({
  to,
  mode,
  tag,
  badge,
  at,
  atPrefix,
  title,
  route,
  children,
  compact,
}: {
  to: string
  /** Tryb planu (odcień kafla); brak = potrzeba bez pasującego planu. */
  mode?: Mode
  /** Preset czynności (zdjęcie i odcień). */
  tag?: string
  badge?: ReactNode
  at: string
  atPrefix?: string
  title: string
  /** Kolejne punkty trasy albo miejsce, krótkimi nazwami. */
  route?: string[]
  /** Odpowiedź silnika: paczka, dodatkowe minuty, status. */
  children?: ReactNode
  compact?: boolean
}) {
  const src = presetImage(tag)
  const tone = mode ? mode.toLowerCase() : 'need'
  return (
    <Link
      to={to}
      className={['atile', `atile--${tone}`, src ? `tint--${tag}` : '', compact ? 'atile--compact' : ''].filter(Boolean).join(' ')}
    >
      <span className="atile__body">
        <span className="atile__top">
          {badge}
          <span className="visually-hidden">, </span>
          <span className="atile__time">
            {atPrefix ? <span className="atile__pre">{atPrefix} </span> : null}
            <time dateTime={at}>{time(at)}</time>
          </span>
        </span>
        <span className="visually-hidden">, </span>
        <span className="atile__title">{title}</span>
        {route && route.length ? (
          <span className="atile__route" title={route.join(' → ')}>
            <span className="visually-hidden">, </span>
            <Icon name={route.length > 1 ? 'route' : 'place'} size={14} />
            <span className="atile__route-text">{route.join(' → ')}</span>
          </span>
        ) : null}
        {children ? (
          <span className="atile__answer">
            <span className="visually-hidden">, </span>
            {children}
          </span>
        ) : null}
      </span>
      <span className="atile__art" aria-hidden="true">
        {src ? (
          <img src={src} alt="" decoding="async" />
        ) : mode ? (
          <span className="atile__mark">
            <Icon name={mode === 'ALONG' ? 'route' : 'match'} size={40} />
          </span>
        ) : (
          <span className="atile__ring" />
        )}
      </span>
      <span className="atile__go" aria-hidden="true">
        <Icon name="arrow" size={16} />
      </span>
    </Link>
  )
}
