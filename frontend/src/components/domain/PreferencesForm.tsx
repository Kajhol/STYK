import { useState, type FormEvent, type ReactNode } from 'react'
import { MODE_LABEL } from '../../api/format.ts'
import type { ContactMode, Preferences } from '../../api/types.ts'
import { Button, CheckboxField, SelectField, TextField, ToggleChip } from '../ui/index.ts'
import './domain.css'

const MODES: ContactMode[] = ['TEXT_ASYNC', 'QUIET', 'BRIEF_TALK', 'GROUP', 'NO_CONTACT_HANDOFF']

/** Formularz granic (Social Battery). Wspólny dla Startu i Ustawień. */
export function PreferencesForm({
  initial,
  submitLabel,
  busy,
  onSubmit,
  secondary,
}: {
  initial: Preferences
  submitLabel: string
  busy?: boolean
  onSubmit: (p: Preferences) => void
  secondary?: ReactNode
}) {
  const [p, setP] = useState(initial)
  const [modesError, setModesError] = useState<string>()
  const [minutesError, setMinutesError] = useState<string>()

  const toggleMode = (m: ContactMode) =>
    setP((prev) => ({
      ...prev,
      allowedModes: prev.allowedModes.includes(m) ? prev.allowedModes.filter((x) => x !== m) : [...prev.allowedModes, m],
    }))

  function submit(e: FormEvent) {
    e.preventDefault()
    const noModes = !p.contactOff && p.allowedModes.length === 0
    const badMinutes = !Number.isInteger(p.maxExtraMinutes) || p.maxExtraMinutes < 0 || p.maxExtraMinutes > 120
    setModesError(noModes ? 'Wybierz co najmniej jedną formę albo włącz tryb OFF.' : undefined)
    setMinutesError(badMinutes ? 'Podaj liczbę minut od 0 do 120.' : undefined)
    if (noModes || badMinutes) return
    onSubmit(p)
  }

  return (
    <form className="prefs stack" onSubmit={submit} noValidate>
      <CheckboxField
        label="Tryb OFF: nie proponuj mi nowych kontaktów"
        hint="Istniejące ustalenia zostają; możesz je anulować w zakładce Moje."
        checked={p.contactOff}
        onChange={(e) => setP({ ...p, contactOff: e.target.checked })}
      />

      <fieldset className="prefs__group" disabled={p.contactOff} aria-describedby={modesError ? 'modes-error' : 'modes-hint'}>
        <legend className="field__label">Formy kontaktu, które dopuszczasz</legend>
        <p id="modes-hint" className="field__hint">
          Możesz wybrać kilka. „Cicho” nie oznacza zgody na rozmowę.
        </p>
        <div className="cluster prefs__chips">
          {MODES.map((m) => (
            <ToggleChip
              key={m}
              pressed={p.allowedModes.includes(m)}
              invalid={Boolean(modesError)}
              onClick={() => toggleMode(m)}
            >
              {MODE_LABEL[m]}
            </ToggleChip>
          ))}
        </div>
        {modesError ? (
          <p id="modes-error" className="field__error" role="alert">
            <span aria-hidden="true">! </span>
            {modesError}
          </p>
        ) : null}
      </fieldset>

      <div className="prefs__row">
        <TextField
          label="Dodatkowy czas na pomoc"
          hint="Minuty ponad Twój plan. 0 też jest w porządku."
          type="number"
          inputMode="numeric"
          min={0}
          max={120}
          step={5}
          value={Number.isNaN(p.maxExtraMinutes) ? '' : p.maxExtraMinutes}
          error={minutesError}
          onChange={(e) => setP({ ...p, maxExtraMinutes: e.target.valueAsNumber })}
        />
        <SelectField
          label="Największa grupa"
          hint="Razem z Tobą."
          value={p.maxGroupSize}
          onChange={(e) => setP({ ...p, maxGroupSize: Number(e.target.value) })}
        >
          <option value={2}>2 osoby</option>
          <option value={3}>3 osoby</option>
          <option value={4}>4 osoby</option>
        </SelectField>
      </div>

      <CheckboxField
        label="Mogą mi się trafiać nowe osoby"
        checked={p.allowNewPeople}
        disabled={p.contactOff}
        onChange={(e) => setP({ ...p, allowNewPeople: e.target.checked })}
      />

      <div className="cluster prefs__actions">
        <Button type="submit" disabled={busy}>
          {busy ? 'Zapisuję…' : submitLabel}
        </Button>
        {secondary}
      </div>
    </form>
  )
}
