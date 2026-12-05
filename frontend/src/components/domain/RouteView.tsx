import { useId } from 'react'
import { time } from '../../api/format.ts'
import type { Place, ScheduleItem } from '../../api/types.ts'
import './domain.css'

/**
 * Along: schemat trasy (wizualizacja wyniku silnika) + lista kroków jako alternatywa dostępna z klawiatury (§8).
 * Schemat jest fikcyjny i nie pokazuje realnych odległości ani linii prostych jako tras.
 */
/** Etykieta nie wychodzi poza schemat: przy krawędziach wyrównana do środka rysunku. */
const anchor = (x: number) => (x < 25 ? 'start' : x > 75 ? 'end' : 'middle')
const labelX = (x: number) => (x < 25 ? x - 3 : x > 75 ? x + 3 : x)

export function RouteView({ schedule, outside = [] }: { schedule: ScheduleItem[]; outside?: Place[] }) {
  const id = useId()
  const points = schedule.map((s) => s.place)
  const path = points.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y * 0.6}`).join(' ')
  return (
    <div className="route">
      <svg
        className="route__map"
        viewBox="-6 -6 112 72"
        role="img"
        aria-labelledby={`${id}-desc`}
      >
        <desc id={`${id}-desc`}>
          Schemat trasy: {points.map((p) => p.label).join(', potem ')}. Szczegóły w liście kroków poniżej.
        </desc>
        <path d={path} className="route__line" />
        {outside.map((p) => (
          <g key={p.id} className="route__node route__node--outside">
            <circle cx={p.x} cy={p.y * 0.6} r={2.4} />
            <text x={labelX(p.x)} y={p.y * 0.6 + 6.5} textAnchor={anchor(p.x)}>
              {p.label} (spoza trasy)
            </text>
          </g>
        ))}
        {schedule.map((s, i) => (
          <g key={`${s.place.id}-${i}`} className={`route__node ${s.kind === 'EXTRA' ? 'route__node--extra' : ''}`}>
            <circle cx={s.place.x} cy={s.place.y * 0.6} r={s.kind === 'EXTRA' ? 3.6 : 2.6} />
            {/* etykieta nad punktem, a gdy następny punkt jest wyżej (linia idzie w górę) — pod punktem */}
            <text
              x={labelX(s.place.x)}
              y={s.place.y * 0.6 + (schedule[i + 1] && schedule[i + 1].place.y < s.place.y ? 7.5 : -5)}
              textAnchor={anchor(s.place.x)}
            >
              {i + 1}. {s.place.label}
            </text>
          </g>
        ))}
      </svg>
      <StepList schedule={schedule} />
    </div>
  )
}

export function StepList({ schedule }: { schedule: ScheduleItem[] }) {
  return (
    <ol className="steps">
      {schedule.map((s, i) => (
        <li key={`${s.place.id}-${i}`} className="steps__item" data-kind={s.kind}>
          <span className="steps__time">{time(s.startAt)}</span>
          <span className="steps__body">
            <span className="steps__place">{s.place.label}</span>
            <span className="steps__label">
              {s.kind === 'EXTRA' ? <span className="steps__tag">dodatkowo</span> : null}
              {s.label}
            </span>
          </span>
        </li>
      ))}
    </ol>
  )
}
