import { MODE_LABEL, range, STATUS_ICON, STATUS_LABEL, STATUS_TONE, minutes } from '../../api/format.ts'
import type { Assignment } from '../../api/types.ts'
import { CardLink, Icon, Tag } from '../ui/index.ts'
import './domain.css'

/** Karta przypisania: kto, co, kiedy, status. Cała karta prowadzi do szczegółów. */
export function AssignmentCard({ assignment: a, userId }: { assignment: Assignment; userId: string }) {
  const host = a.plan.hostId === userId
  return (
    <CardLink to={`/fuzje/${a.id}`} className="asg-card">
      <div className="asg-card__head">
        <h3 className="asg-card__title">{a.need.title}</h3>
        <Tag tone={STATUS_TONE[a.status]}>
          <Icon name={STATUS_ICON[a.status]} size={14} />
          {STATUS_LABEL[a.status]}
        </Tag>
      </div>
      <p className="muted">
        {host ? `Pomagasz: ${a.need.requesterName}` : `Pomaga: ${a.plan.hostName}`} · {MODE_LABEL[a.plan.mode]} · „{a.plan.title}”
      </p>
      <ul role="list" className="meta">
        <li>
          <Icon name="clock" size={16} />
          {range(a.proposedStartAt, a.proposedEndAt)}
        </li>
        <li>
          <Icon name="place" size={16} />
          {(a.need.handoverPlace ?? a.need.servicePlace ?? a.plan.places[0]).label}
        </li>
        <li>Dodatkowo: {minutes(a.extraMinutes)} (szacunek)</li>
      </ul>
    </CardLink>
  )
}
