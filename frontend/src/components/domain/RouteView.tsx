import { useId, useState } from 'react'
import { minutes, time } from '../../api/format.ts'
import type { Place, ScheduleItem } from '../../api/types.ts'
import './domain.css'

/**
 * Along: schemat trasy (wizualizacja wyniku silnika) + lista kroków jako alternatywa dostępna z klawiatury (§8).
 * Schemat przedstawia wyłącznie publiczne punkty kampusu i szacunkowe czasy; nie jest realną mapą.
 */
const anchor = (x: number) => (x < 25 ? 'start' : x > 75 ? 'end' : 'middle')
const labelX = (x: number) => (x < 25 ? x - 3 : x > 75 ? x + 3 : x)
const diffMin = (startIso: string, endIso: string) =>
  Math.max(0, Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60_000))

type RouteViewProps = {
  schedule: ScheduleItem[]
  /** Trasa bazowa planu (bez fuzji) do porównania bazowa vs fuzja. */
  basePlaces?: Place[]
  baselineMinutes?: number
  proposedMinutes?: number
  deltaMinutes?: number
  /** Punkty spoza dozwolonej trasy (np. odrzucone przez PLACE_NOT_ALLOWED). */
  outside?: Place[]
}

export function RouteView({
  schedule,
  basePlaces,
  baselineMinutes,
  proposedMinutes,
  deltaMinutes,
  outside = [],
}: RouteViewProps) {
  const id = useId()
  const [view, setView] = useState<'fusion' | 'base'>('fusion')
  const [activeIndex, setActiveIndex] = useState<number | null>(null)

  const hasFusion = schedule.some((s) => s.kind === 'EXTRA')
  const showFusion = view === 'fusion'
  const points = schedule.map((s) => s.place)
  const base = basePlaces && basePlaces.length >= 2 ? basePlaces : points
  const toPath = (pts: Place[]) => pts.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y * 0.6}`).join(' ')
  const basePath = toPath(base)
  const fusionPath = toPath(points)

  const segments = schedule.slice(0, -1).map((s, i) => {
    const next = schedule[i + 1]
    return {
      from: s.place,
      to: next.place,
      walkMinutes: diffMin(s.endAt, next.startAt),
      mx: (s.place.x + next.place.x) / 2,
      my: ((s.place.y + next.place.y) * 0.6) / 2,
    }
  })

  return (
    <figure className="route">
      {hasFusion && baselineMinutes !== undefined && proposedMinutes !== undefined ? (
        <div className="route__toolbar">
          <div className="route__compare" role="group" aria-label="Porównanie trasy">
            <button
              type="button"
              className="route__toggle"
              aria-pressed={showFusion}
              onClick={() => setView('fusion')}
            >
              Z fuzją ({minutes(proposedMinutes)}
              {deltaMinutes !== undefined ? `, +${minutes(deltaMinutes)}` : ''})
            </button>
            <button
              type="button"
              className="route__toggle"
              aria-pressed={!showFusion}
              onClick={() => setView('base')}
            >
              Tylko bazowa ({minutes(baselineMinutes)})
            </button>
          </div>
        </div>
      ) : null}

      <svg
        className="route__map"
        viewBox="-6 -8 112 78"
        role="img"
        aria-labelledby={`${id}-desc`}
        data-mode={view}
      >
        <desc id={`${id}-desc`}>
          Schemat trasy ({showFusion ? 'z fuzją' : 'bazowa'}): {points.map((p) => p.label).join(', potem ')}.
          {outside.length ? ` Poza trasą: ${outside.map((p) => p.label).join(', ')}.` : ''} Schemat, czasy szacunkowe. Szczegóły w liście kroków poniżej.
        </desc>

        {/* Trasa bazowa (przerywana linia odniesienia) */}
        <path d={basePath} className="route__line route__line--base" />

        {/* Trasa z fuzją (animowane rysowanie z poszanowaniem prefers-reduced-motion) */}
        {showFusion ? <path d={fusionPath} className="route__line route__line--fusion" pathLength={100} /> : null}

        {/* Szacunkowe czasy przejść między punktami (wyliczone z harmonogramu silnika) */}
        {segments.map((seg, i) =>
          seg.walkMinutes > 0 ? (
            <g key={`${seg.from.id}-${seg.to.id}-${i}`} className="route__edge-label" aria-hidden="true">
              <rect x={seg.mx - 6.5} y={seg.my - 2.6} width={13} height={5.2} rx={2.2} />
              <text x={seg.mx} y={seg.my + 0.9} textAnchor="middle">
                ~{seg.walkMinutes}m
              </text>
            </g>
          ) : null,
        )}

        {/* Punkty spoza dozwolonej trasy */}
        {outside.map((p) => (
          <g key={p.id} className="route__node route__node--outside">
            <circle cx={p.x} cy={p.y * 0.6} r={2.4} />
            <text x={labelX(p.x)} y={p.y * 0.6 + 6.5} textAnchor={anchor(p.x)}>
              {p.label} (spoza planu)
            </text>
          </g>
        ))}

        {/* Punkty na trasie */}
        {schedule.map((s, i) => {
          const isExtra = showFusion && s.kind === 'EXTRA'
          const extraMin = isExtra ? diffMin(s.startAt, s.endAt) : 0
          const isActive = activeIndex === i
          const goesUp = schedule[i + 1] && schedule[i + 1].place.y < s.place.y
          return (
            <g
              key={`${s.place.id}-${i}`}
              className={[
                'route__node',
                isExtra ? 'route__node--extra' : '',
                isActive ? 'route__node--active' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {isActive ? <circle cx={s.place.x} cy={s.place.y * 0.6} r={5.4} className="route__pulse" /> : null}
              <circle cx={s.place.x} cy={s.place.y * 0.6} r={isExtra ? 3.5 : 2.6} />
              <text
                x={labelX(s.place.x)}
                y={s.place.y * 0.6 + (goesUp ? 7.5 : -5)}
                textAnchor={anchor(s.place.x)}
              >
                {i + 1}. {s.place.label}
                {extraMin > 0 ? ` (+${extraMin} min)` : ''}
              </text>
            </g>
          )
        })}
      </svg>

      <div className="viz-meta">
        <ul role="list" className="viz-legend" aria-label="Legenda schematu">
          <li>
            <span className="viz-swatch viz-swatch--base" aria-hidden="true" />
            Trasa bazowa
          </li>
          <li>
            <span className="viz-swatch viz-swatch--extra" aria-hidden="true" />
            Przystanek z fuzją
          </li>
          {outside.length ? (
            <li>
              <span className="viz-swatch viz-swatch--outside" aria-hidden="true" />
              Spoza trasy
            </li>
          ) : null}
        </ul>
        <figcaption className="viz-caption">Schemat kampusu (punkty publiczne), czasy szacunkowe.</figcaption>
      </div>

      <StepList
        schedule={schedule}
        mode="ALONG"
        outside={outside}
        activeIndex={activeIndex}
        onActiveChange={setActiveIndex}
      />
    </figure>
  )
}

export function StepList({
  schedule,
  mode = 'ALONG',
  outside = [],
  activeIndex = null,
  onActiveChange,
}: {
  schedule: ScheduleItem[]
  mode?: 'ALONG' | 'TOGETHER'
  outside?: Place[]
  activeIndex?: number | null
  onActiveChange?: (index: number | null) => void
}) {
  return (
    <div className="steps-wrap">
      <ol className="steps" aria-label={mode === 'ALONG' ? 'Lista kroków trasy' : 'Harmonogram okien czasowych'}>
        {schedule.map((s, i) => {
          const duration = diffMin(s.startAt, s.endAt)
          const next = schedule[i + 1]
          const walkMin = mode === 'ALONG' && next ? diffMin(s.endAt, next.startAt) : 0
          const timeText = duration > 0 ? `${time(s.startAt)}–${time(s.endAt)}` : time(s.startAt)
          return (
            <li
              key={`${s.place.id}-${i}`}
              className="steps__item"
              data-kind={s.kind}
              data-active={activeIndex === i ? '' : undefined}
              tabIndex={onActiveChange ? 0 : undefined}
              onFocus={onActiveChange ? () => onActiveChange(i) : undefined}
              onBlur={onActiveChange ? () => onActiveChange(null) : undefined}
              onMouseEnter={onActiveChange ? () => onActiveChange(i) : undefined}
              onMouseLeave={onActiveChange ? () => onActiveChange(null) : undefined}
            >
              <span className="steps__time">
                {timeText}
                {duration > 0 ? (
                  <span className="steps__dur">{s.kind === 'EXTRA' ? `+${minutes(duration)}` : minutes(duration)}</span>
                ) : null}
              </span>
              <span className="steps__body">
                <span className="steps__place">
                  {i + 1}. {s.place.label}
                </span>
                <span className="steps__label">
                  {s.kind === 'EXTRA' ? (
                    <span className="steps__tag">+ dodatkowo</span>
                  ) : (
                    <span className="steps__tag steps__tag--base">bazowy</span>
                  )}
                  {s.label}
                </span>
                {walkMin > 0 && next ? (
                  <span className="steps__walk">
                    Przejście ok. {minutes(walkMin)} → {next.place.label}
                  </span>
                ) : null}
              </span>
            </li>
          )
        })}
      </ol>
      {outside.length ? (
        <p className="steps__outside">
          <strong>Spoza trasy (niedozwolone w planie):</strong> {outside.map((p) => p.label).join(', ')}.
        </p>
      ) : null}
    </div>
  )
}
