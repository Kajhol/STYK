import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import type { Mode, Preset, PresetId } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { ModePicker } from '../components/domain/ModePicker.tsx'
import { Button, CheckboxField, ErrorState, Icon, LoadingState, Notice, SelectField, TextField } from '../components/ui/index.ts'
import './screens.css'

const minutesFromNow = (n: number) => new Date(Date.now() + n * 60_000).toISOString()

const CONDITIONS = [
  'Spotkanie tylko w miejscu publicznym',
  'Bez wykładania pieniędzy (rzeczy opłacone wcześniej)',
  'Bez dokumentów poufnych, kodów i haseł',
]

function PlanForm({ presets, places, initial }: { presets: Preset[]; places: { id: string; label: string }[]; initial?: Preset }) {
  const api = useApi()
  const { userId } = useSession()
  const navigate = useNavigate()
  const [presetId, setPresetId] = useState<PresetId | ''>(initial?.id ?? '')
  const preset = presets.find((p) => p.id === presetId)
  const [mode, setMode] = useState<Mode>(initial?.mode ?? 'ALONG')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [inMinutes, setInMinutes] = useState(15)
  const [budget, setBudget] = useState(8)
  const [ttl, setTtl] = useState(15)
  const [maxRequests, setMaxRequests] = useState(3)
  const [caps, setCaps] = useState<string[]>(initial?.capabilities.map((c) => c.tag) ?? [])
  const [conditions, setConditions] = useState<string[]>(CONDITIONS)
  const [placeId, setPlaceId] = useState(initial?.placeIds[0] ?? places[0].id)
  const [errors, setErrors] = useState<{ title?: string; budget?: string }>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  function applyPreset(id: PresetId | '') {
    setPresetId(id)
    const p = presets.find((x) => x.id === id)
    if (!p) return
    setMode(p.mode)
    setTitle(p.title)
    setCaps(p.capabilities.map((c) => c.tag))
    setPlaceId(p.placeIds[0])
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next = {
      title: title.trim() ? undefined : 'Napisz, co i tak robisz.',
      budget: budget >= 0 && budget <= 60 ? undefined : 'Limit od 0 do 60 minut.',
    }
    setErrors(next)
    if (next.title || next.budget) return
    setBusy(true)
    setError(undefined)
    try {
      const startAt = minutesFromNow(inMinutes)
      const plan = await api.createPlan(userId, {
        mode,
        presetId: presetId || undefined,
        title,
        startAt,
        placeIds: mode === 'ALONG' && preset?.mode === 'ALONG' ? preset.placeIds : [placeId],
        capabilityTags: caps,
        extraBudgetMinutes: budget,
        ttlMinutes: ttl,
        maxRequests,
        maxCostGrosz: 0,
        conditions,
      })
      navigate(`/radar/plan/${plan.id}`, { state: { created: true } })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

  return (
    <form className="add-form stack" onSubmit={submit} noValidate>
      {error ? <Notice tone="error" title="Nie udało się opublikować planu">{error}</Notice> : null}
      <SelectField label="Gotowa czynność" hint="Podpowie tryb, trasę i to, czym możesz się podzielić." value={presetId} onChange={(e) => applyPreset(e.target.value as PresetId | '')}>
        <option value="">Bez szablonu</option>
        {presets.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </SelectField>
      <ModePicker value={mode} onChange={setMode} />
      <TextField label="Co robisz?" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} required />

      {mode === 'ALONG' && preset?.mode === 'ALONG' ? (
        <div className="stack">
          <p className="field__label">Trasa</p>
          <ol className="route-preview">
            {preset.placeIds.map((id) => (
              <li key={id}>{places.find((p) => p.id === id)?.label}</li>
            ))}
          </ol>
          <p className="field__hint">Dodatkowe przystanki tylko po osobnej walidacji. Punkty spoza trasy nie będą proponowane.</p>
        </div>
      ) : (
        <SelectField label="Miejsce (publiczny punkt)" value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </SelectField>
      )}

      {preset && preset.capabilities.length ? (
        <fieldset className="plain-fieldset">
          <legend className="field__label">Czym się dzielisz</legend>
          {preset.capabilities.map((c) => (
            <CheckboxField key={c.tag} label={c.label} hint={c.conditions} checked={caps.includes(c.tag)} onChange={() => setCaps(toggle(caps, c.tag))} />
          ))}
        </fieldset>
      ) : null}

      <div className="add-form__row">
        <TextField label="Start za (min)" type="number" inputMode="numeric" min={0} step={5} value={inMinutes} onChange={(e) => setInMinutes(e.target.valueAsNumber || 0)} />
        <TextField
          label="Limit dodatkowego czasu"
          hint="Twardy limit, w minutach."
          type="number"
          inputMode="numeric"
          min={0}
          max={60}
          value={budget}
          error={errors.budget}
          onChange={(e) => setBudget(e.target.valueAsNumber)}
        />
        <TextField label="Dołączanie przez (min)" hint="TTL, domyślnie 15." type="number" inputMode="numeric" min={5} max={240} step={5} value={ttl} onChange={(e) => setTtl(e.target.valueAsNumber || 15)} />
      </div>
      <SelectField label="Ile osób najwyżej" value={maxRequests} onChange={(e) => setMaxRequests(Number(e.target.value))}>
        {[1, 2, 3, 4].map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </SelectField>

      <fieldset className="plain-fieldset">
        <legend className="field__label">Warunki</legend>
        {CONDITIONS.map((c) => (
          <CheckboxField key={c} label={c} checked={conditions.includes(c)} onChange={() => setConditions(toggle(conditions, c))} />
        ))}
      </fieldset>

      <div className="actions">
        <Button type="submit" disabled={busy}>
          {busy ? 'Publikuję…' : 'Opublikuj plan'}
        </Button>
      </div>
    </form>
  )
}

export function NewPlan() {
  usePageTitle('Nowy plan')
  const api = useApi()
  const [params] = useSearchParams()
  const data = useAsync(() => Promise.all([api.listPresets(), api.listPlaces()]), 'presets-places')
  return (
    <div className="page">
      <Link to="/" className="back-link">
        <Icon name="back" size={18} /> Start
      </Link>
      <header className="page-head">
        <h1>Co i tak robisz?</h1>
        <p className="page-head__lead">Opublikuj plan. Pokażemy, kto może dołączyć w Twoim limicie dodatkowego czasu. Nic nie musisz przyjmować.</p>
      </header>
      {data.status === 'loading' ? <LoadingState /> : null}
      {data.status === 'error' ? <ErrorState onRetry={data.reload}>{data.error.message}</ErrorState> : null}
      {data.status === 'success' ? (
        <PlanForm presets={data.data[0]} places={data.data[1]} initial={data.data[0].find((p) => p.id === params.get('preset'))} />
      ) : null}
    </div>
  )
}
