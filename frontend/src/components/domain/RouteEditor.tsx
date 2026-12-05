import { useId, useState } from 'react'
import type { Place } from '../../api/types.ts'
import { Button, SelectField } from '../ui/index.ts'

/**
 * Trasa Along składana z publicznych punktów (§8 Dodawanie). Kolejność ma znaczenie.
 * Każdy przycisk ma pełną etykietę dla czytnika („Przesuń Ksero wyżej”).
 */
export function RouteEditor({
  places,
  value,
  onChange,
  error,
}: {
  places: Place[]
  value: string[]
  onChange: (ids: string[]) => void
  error?: string
}) {
  const id = useId()
  const free = places.filter((p) => !value.includes(p.id))
  const [toAdd, setToAdd] = useState('')
  const label = (pid: string) => places.find((p) => p.id === pid)?.label ?? pid
  const move = (i: number, d: -1 | 1) => {
    const next = [...value]
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    onChange(next)
  }
  const selected = toAdd || free[0]?.id || ''

  return (
    <fieldset className="plain-fieldset" aria-describedby={error ? `${id}-err` : `${id}-hint`}>
      <legend className="field__label">Trasa (kolejne punkty)</legend>
      <p id={`${id}-hint`} className="field__hint">
        Tylko publiczne punkty. Silnik zaproponuje potrzeby z punktów na tej trasie.
      </p>
      <ol className="route-editor">
        {value.map((pid, i) => (
          <li key={pid} className="route-editor__item">
            <span className="route-editor__label">{label(pid)}</span>
            <Button variant="ghost" className="icon-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Przesuń ${label(pid)} wyżej`}>
              ↑
            </Button>
            <Button variant="ghost" className="icon-btn" disabled={i === value.length - 1} onClick={() => move(i, 1)} aria-label={`Przesuń ${label(pid)} niżej`}>
              ↓
            </Button>
            <Button variant="ghost" className="icon-btn" onClick={() => onChange(value.filter((x) => x !== pid))} aria-label={`Usuń ${label(pid)} z trasy`}>
              ×
            </Button>
          </li>
        ))}
      </ol>
      {free.length ? (
        <div className="route-editor__add">
          <SelectField label="Dodaj punkt" value={selected} onChange={(e) => setToAdd(e.target.value)}>
            {free.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </SelectField>
          <Button
            variant="secondary"
            onClick={() => {
              onChange([...value, selected])
              setToAdd('')
            }}
          >
            Dodaj do trasy
          </Button>
        </div>
      ) : null}
      {error ? (
        <p id={`${id}-err`} className="field__error" role="alert">
          <span aria-hidden="true">! </span>
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}
