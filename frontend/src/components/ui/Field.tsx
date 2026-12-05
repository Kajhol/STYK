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
