import { MODE_LABEL, minutes } from '../../api/format.ts'
import type { ConsentResponse, Role } from '../../api/types.ts'
import { Tag } from '../ui/index.ts'
import './domain.css'

const CONSENT: Record<ConsentResponse, { label: string; tone: 'neutral' | 'green' | 'amber' }> = {
  PENDING: { label: 'Czeka na decyzję', tone: 'amber' },
  YES: { label: 'Zgoda', tone: 'green' },
  // Odmowa innej osoby nie jest pokazywana jako werdykt (§4): tylko „brak zgody”.
  NO: { label: 'Brak zgody', tone: 'neutral' },
  REVOKED: { label: 'Zgoda wycofana', tone: 'neutral' },
}

export function RoleList({ roles }: { roles: Role[] }) {
  return (
    <ul role="list" className="roles">
      {roles.map((r) => (
        <li key={r.userId} className="role">
          <div className="role__head">
            <span className="role__avatar" aria-hidden="true">
              {r.displayName.slice(0, 1)}
            </span>
            <p className="role__name">
              {r.isMe ? 'Ty' : r.displayName}
            </p>
            <Tag tone={CONSENT[r.consent].tone}>{CONSENT[r.consent].label}</Tag>
          </div>
          <dl className="role__facts">
            <div>
              <dt>Wkład</dt>
              <dd>{r.contribution}</dd>
            </div>
            <div>
              <dt>Korzyść</dt>
              <dd>{r.benefit}</dd>
            </div>
            <div>
              <dt>Forma</dt>
              <dd>{MODE_LABEL[r.mode]}</dd>
            </div>
            <div>
              <dt>Dodatkowy czas</dt>
              <dd>{minutes(r.extraMinutes)}</dd>
            </div>
          </dl>
        </li>
      ))}
    </ul>
  )
}
