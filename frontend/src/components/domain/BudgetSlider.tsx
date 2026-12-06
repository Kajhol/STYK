import { useId } from 'react'
import './domain.css'

/**
 * Suwak limitu dodatkowego czasu (§4.2): podgląd bez zapisu, przeliczenie robi API.
 * Natywny range (strzałki, Home/End, PageUp/PageDown) + pole liczbowe; wartość zawsze podana tekstem.
 */
export function BudgetSlider({
  value,
  saved,
  max = 30,
  onChange,
}: {
  value: number
  saved: number
  max?: number
  onChange: (v: number) => void
}) {
  const id = useId()
  const clamp = (n: number) => Math.max(0, Math.min(max, Math.round(n)))
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0
  return (
    <div className="budget">
      <div className="budget__head">
        <label htmlFor={`${id}-range`} className="field__label">
          Limit dodatkowego czasu
        </label>
        <output htmlFor={`${id}-range`} className="delta budget__value">
          +{value} min
        </output>
      </div>
      <p id={`${id}-hint`} className="field__hint">
        {value === saved ? 'Tyle jest ustawione w planie.' : `Podgląd: w planie jest ${saved} min. Nic się nie zapisze, dopóki nie zaproponujesz fuzji.`}
      </p>
      <div className="budget__row">
        <input
          id={`${id}-range`}
          type="range"
          min={0}
          max={max}
          step={1}
          value={value}
          aria-valuetext={`${value} minut`}
          aria-describedby={`${id}-hint`}
          onChange={(e) => onChange(clamp(Number(e.target.value)))}
          className="budget__range"
          style={{ '--slider-pct': `${pct}%` } as React.CSSProperties}
        />
        <label htmlFor={`${id}-num`} className="visually-hidden">
          Limit dodatkowego czasu w minutach
        </label>
        <div className="budget__num-wrap">
          <input
            id={`${id}-num`}
            type="number"
            inputMode="numeric"
            min={0}
            max={max}
            value={value}
            onChange={(e) => {
              const n = e.target.valueAsNumber
              if (!Number.isNaN(n)) onChange(clamp(n))
            }}
            className="budget__num"
          />
          <span className="budget__unit" aria-hidden="true">
            min
          </span>
        </div>
      </div>
    </div>
  )
}
