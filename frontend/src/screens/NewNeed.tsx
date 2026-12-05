import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { MODE_HINT, MODE_LABEL } from '../api/format.ts'
import type { Mode, Place } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { Button, ErrorState, Icon, LoadingState, Notice, SelectField, TextAreaField, TextField, ToggleChip } from '../components/ui/index.ts'
import './screens.css'

const fromNow = (min: number) => new Date(Date.now() + min * 60_000).toISOString()

function NeedForm({ places }: { places: Place[] }) {
  const api = useApi()
  const { userId } = useSession()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [modes, setModes] = useState<Mode[]>(['ALONG', 'TOGETHER'])
  const [placeId, setPlaceId] = useState(places[0].id)
  const [within, setWithin] = useState(120)
  const [service, setService] = useState(10)
  const [errors, setErrors] = useState<{ title?: string; modes?: string }>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next = {
      title: title.trim() ? undefined : 'Opisz, czego potrzebujesz.',
      modes: modes.length ? undefined : 'Wybierz co najmniej jeden tryb.',
    }
    setErrors(next)
    if (next.title || next.modes) return
    setBusy(true)
    setError(undefined)
    try {
      const need = await api.createNeed(userId, {
        title,
        requiredTags: [],
        allowedModes: modes,
        placeId,
        earliestAt: fromNow(0),
        deadlineAt: fromNow(within),
        serviceMinutes: service,
        maxCostGrosz: 0,
      })
      navigate(`/radar/potrzeba/${need.id}`)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <form className="add-form stack" onSubmit={submit} noValidate>
      {error ? <Notice tone="error" title="Nie udało się dodać potrzeby">{error}</Notice> : null}
      <TextAreaField
        label="Czego potrzebujesz?"
        hint="Opisz rezultat, nie musisz znać nazwy narzędzia. Np. „Chcę naprawić spodnie”."
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        error={errors.title}
        required
      />
      <fieldset className="plain-fieldset" aria-describedby={errors.modes ? 'modes-error' : undefined}>
        <legend className="field__label">Jak może się odbyć</legend>
        <div className="cluster">
          {(['ALONG', 'TOGETHER'] as Mode[]).map((m) => (
            <ToggleChip
              key={m}
              pressed={modes.includes(m)}
              invalid={Boolean(errors.modes)}
              onClick={() => setModes(modes.includes(m) ? modes.filter((x) => x !== m) : [...modes, m])}
            >
              {MODE_LABEL[m]}: {MODE_HINT[m].toLowerCase()}
            </ToggleChip>
          ))}
        </div>
        {errors.modes ? (
          <p id="modes-error" className="field__error" role="alert">
            <span aria-hidden="true">! </span>
            {errors.modes}
          </p>
        ) : null}
      </fieldset>
      <SelectField label="Gdzie (publiczny punkt)" value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
        {places.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </SelectField>
      <div className="add-form__row add-form__row--2">
        <TextField label="Na kiedy (w ciągu ilu min)" type="number" inputMode="numeric" min={15} step={15} value={within} onChange={(e) => setWithin(e.target.valueAsNumber || 120)} />
        <TextField label="Ile to zajmie (min)" hint="Szacunek." type="number" inputMode="numeric" min={1} value={service} onChange={(e) => setService(e.target.valueAsNumber || 1)} />
      </div>
      <div className="actions">
        <Button type="submit" disabled={busy}>
          {busy ? 'Dodaję…' : 'Dodaj potrzebę'}
        </Button>
      </div>
    </form>
  )
}

export function NewNeed() {
  usePageTitle('Nowa potrzeba')
  const api = useApi()
  const places = useAsync(() => api.listPlaces(), 'places')
  return (
    <div className="page">
      <Link to="/" className="back-link">
        <Icon name="back" size={18} /> Start
      </Link>
      <header className="page-head">
        <h1>Czego potrzebujesz?</h1>
        <p className="page-head__lead">Potrzeba może czekać pasywnie. Gdy ktoś opublikuje pasujący plan, zobaczysz to w Radarze.</p>
      </header>
      {places.status === 'loading' ? <LoadingState /> : null}
      {places.status === 'error' ? <ErrorState onRetry={places.reload}>{places.error.message}</ErrorState> : null}
      {places.status === 'success' ? <NeedForm places={places.data} /> : null}
    </div>
  )
}
