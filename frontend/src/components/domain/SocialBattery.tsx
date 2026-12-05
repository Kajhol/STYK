import { MODE_LABEL, minutes } from '../../api/format.ts'
import type { Preferences } from '../../api/types.ts'
import { ButtonLink, Tag } from '../ui/index.ts'
import './domain.css'

/** Dyskretne podsumowanie granic (Social Battery, §5.3) na ekranie Dzisiaj. */
export function SocialBattery({ preferences: p }: { preferences: Preferences }) {
  return (
    <section className="battery" aria-labelledby="battery-title">
      <div className="battery__text">
        <h2 id="battery-title" className="battery__title">
          Twoje granice na dziś
        </h2>
        {p.contactOff ? (
          <p>Tryb OFF: nie dostajesz nowych propozycji kontaktu.</p>
        ) : (
          <ul role="list" className="cluster">
            {p.allowedModes.map((m) => (
              <li key={m}>
                <Tag tone="green">{MODE_LABEL[m]}</Tag>
              </li>
            ))}
            <li>
              <Tag>Dodatkowo do {minutes(p.maxExtraMinutes)}</Tag>
            </li>
            <li>
              <Tag>Grupa do {p.maxGroupSize} os.</Tag>
            </li>
          </ul>
        )}
      </div>
      <ButtonLink to="/ustawienia" variant="ghost">
        Zmień granice
      </ButtonLink>
    </section>
  )
}
