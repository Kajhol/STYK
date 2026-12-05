import { useId } from 'react'
import type { MatcherComparison as Data } from '../../api/types.ts'
import { Tag } from '../ui/index.ts'
import './wow.css'

export type MatcherComparisonProps = Data

/**
 * WOW 3: „zwykły matcher vs STYK” na tym samym zbiorze potrzeb.
 * Liczby tylko z propsów; wynik podany tekstem, pasek jest dodatkiem (nie tylko kolor).
 */
export function MatcherComparison({ totalNeeds, baseline, styk, synthetic }: MatcherComparisonProps) {
  const id = useId()
  const rows = [
    { ...baseline, tone: 'base' as const },
    { ...styk, tone: 'styk' as const },
  ]
  return (
    <section className="wow wow--compare" aria-labelledby={`${id}-title`}>
      <div className="compare__head">
        <h2 id={`${id}-title`}>Zwykły matcher a STYK</h2>
        {synthetic ? <Tag tone="amber">Dane przykładowe</Tag> : null}
      </div>
      <p className="muted">Ile z {totalNeeds} potrzeb da się pokryć na tych samych danych.</p>
      <dl className="compare__rows">
        {rows.map((r) => (
          <div key={r.label} className={`compare__row compare__row--${r.tone}`}>
            <dt className="compare__label">
              {r.label}
              <span className="compare__desc">{r.description}</span>
            </dt>
            <dd className="compare__value">
              <span className="compare__num">
                {r.covered}
                <span className="compare__of">/{totalNeeds}</span>
              </span>
              <span className="visually-hidden"> potrzeb pokrytych</span>
              <span className="compare__bar" aria-hidden="true">
                <span style={{ width: `${totalNeeds ? (r.covered / totalNeeds) * 100 : 0}%` }} />
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
