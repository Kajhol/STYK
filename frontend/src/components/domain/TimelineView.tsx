import { useId } from 'react'
import { minutes, time } from '../../api/format.ts'
import type { IsoDateTime, ScheduleItem } from '../../api/types.ts'
import { StepList } from './RouteView.tsx'
import './domain.css'

const diffMin = (startIso: string, endIso: string) =>
  Math.max(0, Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60_000))

/**
 * Together: oś czasu z bazową czynnością i dodatkowymi oknami (§8), do końca limitu gospodarza.
 * Pasek jest wizualizacją wyniku silnika; te same informacje są w liście kroków poniżej (dostępnej z klawiatury).
 */
export function TimelineView({ schedule, windowEnd }: { schedule: ScheduleItem[]; windowEnd: IsoDateTime }) {
  const descId = useId()
  if (schedule.length === 0) return null

  const start = Math.min(...schedule.map((s) => new Date(s.startAt).getTime()))
  const maxItemEnd = Math.max(...schedule.map((s) => new Date(s.endAt).getTime()))
  const end = Math.max(new Date(windowEnd).getTime(), maxItemEnd, start + 60_000)
  const total = Math.max(end - start, 1)
  const pct = (ms: number) => Math.min(100, Math.max(0, ((ms - start) / total) * 100))

  // Unikalne znaczniki czasu (początek, granice bloków, koniec okna), odfiltrowane jeśli zbyt blisko siebie
  const rawTicks = Array.from(
    new Set([start, ...schedule.flatMap((s) => [new Date(s.startAt).getTime(), new Date(s.endAt).getTime()]), end]),
  ).sort((a, b) => a - b)

  const ticks = rawTicks.reduce<number[]>((acc, ms, idx) => {
    const isLast = idx === rawTicks.length - 1
    if (acc.length === 0 || isLast) {
      if (isLast && acc.length > 1 && pct(ms) - pct(acc[acc.length - 1]) < 10) {
        acc[acc.length - 1] = ms
      } else {
        acc.push(ms)
      }
      return acc
    }
    if (pct(ms) - pct(acc[acc.length - 1]) >= 12) acc.push(ms)
    return acc
  }, [])

  const freeMinutes = Math.max(0, Math.round((end - maxItemEnd) / 60_000))

  return (
    <figure className="timeline">
      <div
        className="timeline__bar"
        role="img"
        aria-labelledby={descId}
      >
        <span id={descId} className="visually-hidden">
          Oś czasu od {time(new Date(start).toISOString())} do {time(new Date(end).toISOString())}:{' '}
          {schedule.map((s) => `${s.label} (${time(s.startAt)}–${time(s.endAt)})`).join('; ')}.
          {freeMinutes > 0 ? ` Pozostały limit: ${minutes(freeMinutes)}.` : ''} Czasy szacunkowe.
        </span>
        {schedule.map((s, i) => {
          const left = pct(new Date(s.startAt).getTime())
          const right = pct(new Date(s.endAt).getTime())
          const width = Math.max(right - left, 2)
          const dur = diffMin(s.startAt, s.endAt)
          const shortWho = s.label.split(':')[0]
          return (
            <span
              key={`${s.startAt}-${i}`}
              className={`timeline__block timeline__block--${s.kind.toLowerCase()}`}
              style={{ left: `${left}%`, width: `${width}%` }}
              title={`${s.label} (${time(s.startAt)}–${time(s.endAt)}, ${minutes(dur)})`}
              aria-hidden="true"
            >
              {width >= 14 ? (
                <span className="timeline__block-text">
                  {shortWho} {s.kind === 'EXTRA' ? `+${dur}m` : `${dur}m`}
                </span>
              ) : null}
            </span>
          )
        })}
      </div>

      <div className="timeline__scale" aria-hidden="true">
        {ticks.map((ms, i) => {
          const p = pct(ms)
          const align = i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'center'
          return (
            <span
              key={ms}
              className={`timeline__tick timeline__tick--${align}`}
              style={{ left: `${p}%` }}
            >
              {time(new Date(ms).toISOString())}
            </span>
          )
        })}
      </div>

      <div className="viz-meta">
        <ul role="list" className="viz-legend" aria-label="Legenda osi czasu">
          <li>
            <span className="viz-swatch viz-swatch--tbase" aria-hidden="true" />
            Czynność bazowa
          </li>
          <li>
            <span className="viz-swatch viz-swatch--extra" aria-hidden="true" />
            Dodatkowe okno (fuzja)
          </li>
          {freeMinutes > 0 ? (
            <li>
              <span className="viz-swatch viz-swatch--free" aria-hidden="true" />
              Wolny limit ({minutes(freeMinutes)})
            </li>
          ) : null}
        </ul>
        <figcaption className="viz-caption">Oś czasu (sekwencyjnie, punkt publiczny), czasy szacunkowe.</figcaption>
      </div>

      <StepList schedule={schedule} mode="TOGETHER" />
    </figure>
  )
}
