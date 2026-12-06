import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import './Field.css'

type FieldShellProps = {
  label: string
  /** Podpowiedź pod etykietą (czytana przez czytnik ekranu). */
  hint?: string
  /** Komunikat błędu; ustawia aria-invalid i role="alert" przy pojawieniu się. */
  error?: string
  /** Ukryj etykietę wizualnie (zostaje dla czytników) — tylko gdy kontekst jest oczywisty. */
  hideLabel?: boolean
}

function useFieldIds(hint?: string, error?: string) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  return { id, hintId, errorId, describedBy }
}

function Shell({
  id,
  label,
  hint,
  hintId,
  error,
  errorId,
  hideLabel,
  required,
  children,
}: FieldShellProps & { id: string; hintId?: string; errorId?: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="field" data-invalid={error ? 'true' : undefined}>
      <label htmlFor={id} className={hideLabel ? 'visually-hidden' : 'field__label'}>
        {label}
        {required ? <span className="field__req"> (wymagane)</span> : null}
      </label>
      {hint ? (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      ) : null}
      {children}
      {error ? (
        <p id={errorId} className="field__error" role="alert">
          <span aria-hidden="true">! </span>
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function TextField({
  label,
  hint,
  error,
  hideLabel,
  ...rest
}: FieldShellProps & InputHTMLAttributes<HTMLInputElement>) {
  const ids = useFieldIds(hint, error)
  return (
    <Shell {...ids} label={label} hint={hint} error={error} hideLabel={hideLabel} required={rest.required}>
      <input
        id={ids.id}
        className="field__control"
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        {...rest}
      />
    </Shell>
  )
}

export function TextAreaField({
  label,
  hint,
  error,
  hideLabel,
  ...rest
}: FieldShellProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ids = useFieldIds(hint, error)
  return (
    <Shell {...ids} label={label} hint={hint} error={error} hideLabel={hideLabel} required={rest.required}>
      <textarea
        id={ids.id}
        className="field__control field__control--area"
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        rows={3}
        {...rest}
      />
    </Shell>
  )
}

export function SelectField({
  label,
  hint,
  error,
  hideLabel,
  children,
  ...rest
}: FieldShellProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const ids = useFieldIds(hint, error)
  return (
    <Shell {...ids} label={label} hint={hint} error={error} hideLabel={hideLabel} required={rest.required}>
      <select
        id={ids.id}
        className="field__control field__control--select"
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        {...rest}
      >
        {children}
      </select>
    </Shell>
  )
}

/** Pole wyboru (natywny checkbox) z etykietą; cały wiersz ma co najmniej 44 px. */
export function CheckboxField({
  label,
  hint,
  error,
  ...rest
}: Omit<FieldShellProps, 'hideLabel'> & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const ids = useFieldIds(hint, error)
  return (
    <div className="field field--check" data-invalid={error ? 'true' : undefined}>
      <div className="check">
        <input
          id={ids.id}
          type="checkbox"
          className="check__box"
          aria-invalid={error ? true : undefined}
          aria-describedby={ids.describedBy}
          {...rest}
        />
        <label htmlFor={ids.id} className="check__label">
          {label}
        </label>
      </div>
      {hint ? (
        <p id={ids.hintId} className="field__hint check__hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={ids.errorId} className="field__error" role="alert">
          <span aria-hidden="true">! </span>
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Wiersz w stylu iOS z etykietą po lewej i szklanym stepperem (− wartość +) po prawej. */
export function StepperField({
  label,
  hint,
  error,
  value,
  onChangeValue,
  min = 0,
  max = 999,
  step = 1,
  unit,
}: {
  label: string
  hint?: string
  error?: string
  value: number
  onChangeValue: (next: number) => void
  min?: number
  max?: number
  step?: number
  unit?: string
}) {
  const ids = useFieldIds(hint, error)
  const safe = Number.isFinite(value) ? value : 0
  const clamp = (n: number) => Math.min(max, Math.max(min, n))

  return (
    <div className="field field--row" data-invalid={error ? 'true' : undefined}>
      <div className="field__row-top">
        <div className="field__row-copy">
          <label htmlFor={ids.id} className="field__label">
            {label}
          </label>
          {hint ? (
            <p id={ids.hintId} className="field__hint">
              {hint}
            </p>
          ) : null}
        </div>
        <div className="stepper">
          <button
            type="button"
            className="stepper__btn"
            aria-label="Zmniejsz"
            disabled={safe <= min}
            onClick={() => onChangeValue(clamp(safe - step))}
          >
            −
          </button>
          <span className="stepper__val">
            <input
              id={ids.id}
              type="number"
              inputMode="numeric"
              className="stepper__input"
              min={min}
              max={max}
              step={step}
              value={Number.isFinite(value) ? value : ''}
              aria-invalid={error ? true : undefined}
              aria-describedby={ids.describedBy}
              onChange={(e) => onChangeValue(e.target.valueAsNumber)}
            />
            {unit ? <span className="stepper__unit">{unit}</span> : null}
          </span>
          <button
            type="button"
            className="stepper__btn"
            aria-label="Zwiększ"
            disabled={safe >= max}
            onClick={() => onChangeValue(clamp(safe + step))}
          >
            +
          </button>
        </div>
      </div>
      {error ? (
        <p id={ids.errorId} className="field__error" role="alert">
          <span aria-hidden="true">! </span>
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Wiersz w stylu iOS z etykietą po lewej i szklanym przełącznikiem segmentowym po prawej. */
export function SegmentedField<T extends string | number>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string
  hint?: string
  value: T
  options: { value: T; label: string }[]
  onChange: (next: T) => void
}) {
  const id = useId()
  return (
    <div className="field field--row">
      <div className="field__row-top">
        <div className="field__row-copy">
          <label htmlFor={id} className="field__label">
            {label}
          </label>
          {hint ? <p className="field__hint">{hint}</p> : null}
        </div>
        <select
          id={id}
          className="visually-hidden"
          tabIndex={-1}
          value={String(value)}
          onChange={(e) => {
            const match = options.find((opt) => String(opt.value) === e.target.value)
            if (match) onChange(match.value)
          }}
        >
          {options.map((opt) => (
            <option key={String(opt.value)} value={String(opt.value)}>
              {opt.label}
            </option>
          ))}
        </select>
        <div className="seg" role="group">
          {options.map((opt) => (
            <button
              key={String(opt.value)}
              type="button"
              className="seg__btn"
              aria-pressed={opt.value === value}
              onClick={() => onChange(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
