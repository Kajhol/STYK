import { useId } from 'react'
import { MODE_HINT, MODE_LABEL } from '../../api/format.ts'
import type { Mode } from '../../api/types.ts'
import './domain.css'

/** Wybór trybu: natywne radio w <fieldset> (strzałki działają same). */
export function ModePicker({ value, onChange, legend = 'Tryb' }: { value: Mode; onChange: (m: Mode) => void; legend?: string }) {
  const name = useId()
  return (
    <fieldset className="mode-picker">
      <legend className="field__label">{legend}</legend>
      <div className="mode-picker__options">
        {(['ALONG', 'TOGETHER'] as Mode[]).map((m) => (
          <label key={m} className="mode-option" data-checked={value === m || undefined}>
            <input type="radio" name={name} value={m} checked={value === m} onChange={() => onChange(m)} className="mode-option__input" />
            <span className={`mode-option__line mode-option__line--${m.toLowerCase()}`} aria-hidden="true" />
            <span className="mode-option__text">
              <span className="mode-option__title">{MODE_LABEL[m]}</span>
              <span className="mode-option__hint">{MODE_HINT[m]}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
