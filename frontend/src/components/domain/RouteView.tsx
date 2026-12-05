import { time } from '../../api/format.ts'
import type { Mode, Place, ScheduleItem } from '../../api/types.ts'
import './domain.css'

const extraMinutes = (s: ScheduleItem) => Math.round((new Date(s.endAt).getTime() - new Date(s.startAt).getTime()) / 60_000)

/**
 * Schemat linii (§8): wynik silnika jako linia z przystankami, jak na planie metra.
 * Jedna lista <ol>: na telefonie pionowo, od 768 px poziomo. To jednocześnie lista kroków
 * dostępna z klawiatury i czytnika, więc nie ma osobnej „alternatywy tekstowej”.
 * Schemat, nie mapa: odstępy nie oznaczają odległości.
 */
export function RouteView({ schedule, outside = [], mode = 'ALONG' }: { schedule: ScheduleItem[]; outside?: Place[]; mode?: Mode }) {
  return (
    <figure className="line-figure">
      <ol className={`line line--${mode.toLowerCase()}`} aria-label="Przystanki na trasie">
        {schedule.map((s, i) => (
          <li key={`${s.place.id}-${i}`} className="stop" data-kind={s.kind}>
            <time className="stop__time" dateTime={s.startAt}>
              {time(s.startAt)}
            </time>
            <span className="stop__dot" aria-hidden="true" />
            <span className="stop__body">
              <span className="stop__name">{s.place.label}</span>
              <span className="stop__what">{s.label}</span>
              {s.kind === 'EXTRA' && extraMinutes(s) > 0 ? <span className="delta delta--sm">+{extraMinutes(s)} min</span> : null}
            </span>
          </li>
        ))}
      </ol>
      {outside.length ? (
        <p className="line-outside">
          <span className="line-outside__dot" aria-hidden="true" />
          Poza trasą: {outside.map((p) => p.label).join(', ')}
        </p>
      ) : null}
      <figcaption className="line-caption">Schemat, nie mapa. Czasy są szacunkowe.</figcaption>
    </figure>
  )
}

/** Lista kroków (kompaktowa) — używana pod osią czasu. */
export function StepList({ schedule }: { schedule: ScheduleItem[] }) {
  return (
    <ol className="steps">
      {schedule.map((s, i) => (
        <li key={`${s.place.id}-${i}`} className="steps__item" data-kind={s.kind}>
          <time className="steps__time" dateTime={s.startAt}>
            {time(s.startAt)}–{time(s.endAt)}
          </time>
          <span className="steps__label">{s.label}</span>
          {s.kind === 'EXTRA' ? <span className="delta delta--sm">+{extraMinutes(s)} min</span> : null}
        </li>
      ))}
    </ol>
  )
}
