import { formatTimeRange, MODE_LABEL, minutes, STATUS_LABEL, STATUS_TONE } from '../../api/format.ts'
import type { Opportunity } from '../../api/types.ts'
import { CardLink, Icon, Tag } from '../ui/index.ts'
import './domain.css'

/** Karta propozycji: cel, Twój wkład i korzyść, forma, czas, miejsce, status. Cała karta prowadzi do szczegółów. */
export function OpportunityCard({ opportunity: o }: { opportunity: Opportunity }) {
  const mine = o.roles.find((r) => r.isMe)
  const others = o.roles.filter((r) => !r.isMe).map((r) => r.displayName)
  return (
    <CardLink to={`/mozliwosci/${o.id}`} className="opp-card">
      <div className="opp-card__head">
        <h3 className="opp-card__title">{o.title}</h3>
        <Tag tone={STATUS_TONE[o.status]}>{STATUS_LABEL[o.status]}</Tag>
      </div>
      <p className="opp-card__goal">{o.goal}</p>
      {mine ? (
        <dl className="opp-card__facts">
          <div>
            <dt>Twój wkład</dt>
            <dd>{mine.contribution}</dd>
          </div>
          <div>
            <dt>Dla Ciebie</dt>
            <dd>{mine.benefit}</dd>
          </div>
        </dl>
      ) : null}
      <ul role="list" className="opp-card__meta">
        <li>
          <Icon name="clock" size={16} />
          {formatTimeRange(o.startAt, o.endAt)}
        </li>
        <li>
          <Icon name="place" size={16} />
          {o.zone.name}
        </li>
        {mine ? <li>{MODE_LABEL[mine.mode]}</li> : null}
        {mine ? <li>Dodatkowo: {minutes(mine.extraMinutes)}</li> : null}
        {others.length ? <li>Z: {others.join(', ')}</li> : null}
      </ul>
      <span className="opp-card__more" aria-hidden="true">
        Szczegóły <Icon name="arrow" size={16} />
      </span>
    </CardLink>
  )
}
