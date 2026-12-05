import { useId } from 'react'
import { minutes, newPeopleAcc, people, possibilities } from '../../api/format.ts'
import type { SimulationResult } from '../../api/types.ts'
import { Button } from '../ui/index.ts'
import './wow.css'

export type PotentialSliderProps = {
  /** Aktualnie zapisany limit dodatkowych minut. */
  savedMinutes: number
  /** Wartość na suwaku (symulacja, bez zapisu). */
  value: number
  max: number
  step: number
  onChange: (value: number) => void
  /** Wynik symulatora dla `value`; null, gdy jeszcze go nie ma. */
  result: SimulationResult | null
  /** true, gdy wynik jest liczony dla nowej wartości. */
  pending?: boolean
  onApply: () => void
  applying?: boolean
}

/**
 * WOW 2: suwak potencjału. Suwak niczego nie zapisuje (§5.5); zapis tylko przyciskiem „Zastosuj”.
 * Wszystkie liczby pochodzą z `result` (symulator), komponent niczego nie liczy.
 */
export function PotentialSlider({
  savedMinutes,
  value,
  max,
  step,
  onChange,
  result,
  pending,
  onApply,
  applying,
}: PotentialSliderProps) {
  const id = useId()
  const added = result?.added.length ?? 0
  const delta = value - savedMinutes
  const headline =
    !result ? 'Liczę…'
    : delta <= 0 ? `Teraz masz ${possibilities(result.baselineCount)}.`
    : added === 0 ? `+${minutes(delta)} nic jeszcze nie zmienia.`
    : `+${minutes(delta)} odblokuje ${newPeopleAcc(result.uniqueOtherPeopleCount)} w ${added === 1 ? '1 nowej możliwości' : `${added} nowych możliwościach`}.`

  return (
    <section className="wow wow--slider" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>Co odblokujesz dodatkowym czasem?</h2>
      <p className="muted">Symulacja na tych samych danych. Nic się nie zapisuje, nikt nie dostaje powiadomień.</p>

      <div className="slider">
        <label htmlFor={`${id}-range`} className="field__label">
          Dodatkowe minuty
        </label>
        <div className="slider__row">
          <input
            id={`${id}-range`}
            type="range"
            min={0}
            max={max}
            step={step}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            aria-valuetext={`${value} minut`}
            className="slider__range"
          />
          <label htmlFor={`${id}-num`} className="visually-hidden">
            Dodatkowe minuty, pole liczbowe
          </label>
          <input
            id={`${id}-num`}
            type="number"
            min={0}
            max={max}
            step={step}
            value={value}
            onChange={(e) => {
              const n = e.target.valueAsNumber
              if (!Number.isNaN(n)) onChange(Math.min(max, Math.max(0, n)))
            }}
            className="field__control slider__num"
          />
        </div>
      </div>

      <div className="slider__result" aria-live="polite" aria-busy={pending || !result}>
        <p className="slider__headline">{headline}</p>
        {result && result.added.length > 0 ? (
          <ul role="list" className="slider__list">
            {result.added.map((a) => (
              <li key={a.key} className="slider__item">
                <span className="slider__plus" aria-hidden="true">
                  +
                </span>
                <div>
                  <p className="slider__item-title">{a.title}</p>
                  <p className="muted">
                    {a.explanation} Potrzeba {minutes(a.requiredExtraMinutes)}, {people(a.participantCount)}.
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {result && result.removed.length > 0 ? (
          <p>Ta zmiana zamyka {result.removed.length} możliwości.</p>
        ) : null}
        {result?.alternativeNotCumulative && added > 1 ? (
          <p className="muted">To alternatywy, nie plan na raz: nie wszystkie da się zrobić jednocześnie.</p>
        ) : null}
      </div>

      <div className="slider__apply">
        <Button onClick={onApply} disabled={delta === 0 || applying}>
          {applying ? 'Zapisuję…' : `Zastosuj ${minutes(value)}`}
        </Button>
        <p className="muted slider__saved">Teraz zapisane: {minutes(savedMinutes)}</p>
      </div>
    </section>
  )
}
