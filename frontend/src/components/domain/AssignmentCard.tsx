import { STATUS_LABEL, STATUS_TONE } from '../../api/format.ts'
import type { Assignment } from '../../api/types.ts'
import { Tag } from '../ui/index.ts'
import { ActivityTile } from './ActivityTile.tsx'
import { shortPlace } from './place.ts'
import { StatusIcon } from './StatusIcon.tsx'
import './domain.css'

/** Kafel fuzji: zdjęcie czynności gospodarza, godzina, co i z kim, status słowem i ikoną, dodatkowe minuty. */
export function AssignmentCard({ assignment: a, userId }: { assignment: Assignment; userId: string }) {
  const host = a.plan.hostId === userId
  const place = a.need.handoverPlace ?? a.need.servicePlace ?? a.plan.places[0]
  return (
    <ActivityTile
      to={`/fuzje/${a.id}`}
      mode={a.plan.mode}
      tag={a.plan.actionTag}
      badge={
        <Tag tone={STATUS_TONE[a.status]}>
          <StatusIcon status={a.status} /> {STATUS_LABEL[a.status]}
        </Tag>
      }
      at={a.proposedStartAt}
      title={a.need.title}
      route={[shortPlace(place.label)]}
    >
      {host ? `Pomagasz: ${a.need.requesterName}, dołożysz` : `Pomoże Ci ${a.plan.hostName}, dołoży`}{' '}
      <span className="delta delta--sm">+{a.extraMinutes} min</span>
    </ActivityTile>
  )
}
