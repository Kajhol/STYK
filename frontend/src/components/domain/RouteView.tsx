import { minutes, time } from '../../api/format.ts'
import type { Mode, Place, ScheduleItem } from '../../api/types.ts'
import './domain.css'

const diffMin = (startIso: string, endIso: string) =>
  Math.max(0, Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60_000))

/**
 * Schemat linii (§8): wynik silnika jako linia z przystankami, jak na planie metra.
 * Jedna lista <ol>: na telefonie pionowo, od 768 px poziomo. To jednocześnie lista kroków
 * dostępna z klawiatury i czytnika (3.4 / T14).
 * Schemat, nie mapa: odstępy nie oznaczają odległości.
 */
export function RouteView({ schedule, outside = [], mode = 'ALONG' }: { schedule: ScheduleItem[]; outside?: Place[]; mode?: Mode }) {
  return (
    <figure className="line-figure">
      <ol className={`line line--${mode.toLowerCase()}`} aria-label="Przystanki na trasie">
        {schedule.map((s, i) => {
          const extra = diffMin(s.startAt, s.endAt)
          const next = schedule[i + 1]
          const walk = mode === 'ALONG' && next ? diffMin(s.endAt, next.startAt) : 0
          return (
            <li key={`${s.place.id}-${i}`} className="stop" data-kind={s.kind} tabIndex={0}>
              <time className="stop__time" dateTime={s.startAt}>
                {time(s.startAt)}
              </time>
              <span className="stop__dot" aria-hidden="true" />
              <span className="stop__body">
                <span className="stop__name">{s.place.label}</span>
                <span className="stop__what">{s.label}</span>
                {s.kind === 'EXTRA' && extra > 0 ? <span className="delta delta--sm">+{minutes(extra)}</span> : null}
                {walk > 0 && next ? (
                  <span className="stop__walk">
                    Przejście ok. {minutes(walk)} → {next.place.label}
                  </span>
                ) : null}
              </span>
            </li>
          )
        })}
      </ol>
      {outside.length ? (
        <p className="line-outside">
          <span className="line-outside__dot" aria-hidden="true" />
          Poza trasą (niedozwolone w planie): {outside.map((p) => p.label).join(', ')}
        </p>
      ) : null}
      <figcaption className="line-caption">Schemat kampusu (punkty publiczne), nie mapa. Czasy są szacunkowe.</figcaption>
    </figure>
  )
}

/** Lista kroków (kompaktowa) — używana pod osią czasu jako alternatywa dostępna z klawiatury. */
export function StepList({ schedule }: { schedule: ScheduleItem[] }) {
  return (
    <ol className="steps" aria-label="Harmonogram okien czasowych">
      {schedule.map((s, i) => {
        const dur = diffMin(s.startAt, s.endAt)
        return (
          <li key={`${s.place.id}-${i}`} className="steps__item" data-kind={s.kind}>
            <time className="steps__time" dateTime={s.startAt}>
              {time(s.startAt)}–{time(s.endAt)}
            </time>
            <span className="steps__body">
              <span className="steps__label">{s.label}</span>
              <span className="steps__place">{s.place.label}</span>
            </span>
            {s.kind === 'EXTRA' ? (
              <span className="delta delta--sm">+{minutes(dur)}</span>
            ) : (
              <span className="steps__base-dur">{minutes(dur)}</span>
            )}
          </li>
        )
      })}
    </ol>
  )
}
