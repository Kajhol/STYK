import { MODE_LABEL, MODE_TONE, STATUS_LABEL, STATUS_TONE, time } from '../../api/format.ts'
import type { Assignment } from '../../api/types.ts'
import { CardLink, Icon, Tag } from '../ui/index.ts'
import { PresetThumb } from './PresetThumb.tsx'
import { StatusIcon } from './StatusIcon.tsx'
import './domain.css'

/** Karta fuzji: zdjęcie czynności gospodarza, godzina, co i z kim, status słowem i ikoną. */
export function AssignmentCard({ assignment: a, userId }: { assignment: Assignment; userId: string }) {
  const host = a.plan.hostId === userId
  const place = a.need.handoverPlace ?? a.need.servicePlace ?? a.plan.places[0]
  return (
    <CardLink to={`/fuzje/${a.id}`} className={`trip trip--${a.plan.mode.toLowerCase()}`}>
      <PresetThumb tag={a.plan.actionTag} mode={a.plan.mode} />
      <span className="trip__body">
        <time className="trip__time" dateTime={a.proposedStartAt}>
          {time(a.proposedStartAt)}
        </time>
        <span className="trip__title">{a.need.title}</span>
        <span className="trip__meta">
          {host ? `Pomagasz osobie: ${a.need.requesterName}` : `Pomaga: ${a.plan.hostName}`}, {place.label}
        </span>
        <span className="cluster">
          <Tag tone={STATUS_TONE[a.status]}>
            <StatusIcon status={a.status} /> {STATUS_LABEL[a.status]}
          </Tag>
          <Tag tone={MODE_TONE[a.plan.mode]}>{MODE_LABEL[a.plan.mode]}</Tag>
          <span className="delta delta--sm">+{a.extraMinutes} min</span>
        </span>
      </span>
      <span className="trip__go" aria-hidden="true">
        <Icon name="arrow" size={15} />
      </span>
    </CardLink>
  )
}
