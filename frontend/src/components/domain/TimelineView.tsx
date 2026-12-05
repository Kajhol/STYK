import { time } from '../../api/format.ts'
import type { IsoDateTime, ScheduleItem } from '../../api/types.ts'
import { StepList } from './RouteView.tsx'
import './domain.css'

/**
 * Together: oś czasu z bazową czynnością i dodatkowymi oknami (§8), do końca limitu gospodarza.
 * Pasek jest dodatkiem wizualnym; te same informacje są w liście kroków.
 */
export function TimelineView({ schedule, windowEnd }: { schedule: ScheduleItem[]; windowEnd: IsoDateTime }) {
  const start = new Date(schedule[0].startAt).getTime()
  const end = new Date(windowEnd).getTime()
  const total = Math.max(end - start, 1)
  const pct = (iso: IsoDateTime) => ((new Date(iso).getTime() - start) / total) * 100
  return (
    <div className="timeline">
      <div className="timeline__bar" aria-hidden="true">
        {schedule.map((s, i) => (
          <span
            key={i}
            className={`timeline__block timeline__block--${s.kind.toLowerCase()}`}
            style={{ left: `${pct(s.startAt)}%`, width: `${pct(s.endAt) - pct(s.startAt)}%` }}
            title={s.label}
          />
        ))}
      </div>
      <div className="timeline__scale" aria-hidden="true">
        <span>{time(schedule[0].startAt)}</span>
        <span>{time(windowEnd)}</span>
      </div>
      <StepList schedule={schedule} />
    </div>
  )
}
