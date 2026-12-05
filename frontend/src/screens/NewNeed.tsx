import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { MODE_LABEL, MODE_TONE } from '../api/format.ts'
import type { Mode, NeedSuggestion, Place, Preset, SuggestionField } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { CampusMap } from '../components/domain/CampusMap.tsx'
import { Button, ErrorState, Icon, LoadingState, Notice, SelectField, Tag, TextAreaField, TextField, ToggleChip } from '../components/ui/index.ts'
import './screens.css'

/** Dzisiejsza (albo jutrzejsza, day = 1) data z godziną „HH:MM” (czas lokalny) jako ISO z offsetem. */
function todayAt(hhmm: string, day = 0): string {
  const [h, m] = hhmm.split(':').map(Number)
  const d = new Date()
  d.setDate(d.getDate() + day)
  d.setHours(h, m, 0, 0)
  return d.toISOString()
}
const pad = (n: number) => String(n).padStart(2, '0')
const DAY_LABEL = ['dziś', 'jutro'] as const
/** Godzina „HH:MM” i dzień (0 dziś, 1 jutro) z czasu ISO, w strefie przeglądarki. */
function splitIso(iso: string): { hhmm: string; day: number } {
  const d = new Date(iso)
  const midnight = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const day = Math.round((midnight(d) - midnight(new Date())) / 86_400_000)
  return { hhmm: `${pad(d.getHours())}:${pad(d.getMinutes())}`, day: Math.min(Math.max(day, 0), 1) }
}

const FIELD_LABEL: Record<SuggestionField, string> = {
  title: 'opis',
  requiredTags: 'rodzaj pomocy',
  allowedModes: 'tryb',
  placeId: 'miejsce',
  earliestAt: 'od kiedy',
  deadlineAt: 'do kiedy',
  serviceMinutes: 'czas obsługi',
  maxCostGrosz: 'koszt',
}
function nowPlus(min: number): string {
  const d = new Date(Date.now() + min * 60_000)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const TAG_LABEL: Record<string, string> = {
  odbior: 'odbiór',
  wydruk: 'wydruk',
  przekazanie: 'przekazanie',
  zakupy: 'zakupy',
  szycie: 'szycie',
  naprawa_odziezy: 'naprawa ubrań',
  gotowanie: 'gotowanie',
  nauka_gotowania: 'nauka gotowania',
  nauka: 'nauka',
}

type Errors = { title?: string; modes?: string; window?: string; cost?: string }

function NeedForm({ places, presets }: { places: Place[]; presets: Preset[] }) {
  const api = useApi()
  const { userId } = useSession()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [chosenTags, setChosenTags] = useState<string[]>([])
  const tags = [...new Set([...presets.flatMap((p) => p.tags), ...chosenTags])]
  const [modes, setModes] = useState<Mode[]>(['ALONG', 'TOGETHER'])
  const [placeId, setPlaceId] = useState(places[0].id)
  const [from, setFrom] = useState(() => nowPlus(0))
  const [to, setTo] = useState(() => nowPlus(180))
  const [day, setDay] = useState(0)
  const [service, setService] = useState(10)
  const [cost, setCost] = useState('0')
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [assist, setAssist] = useState<{ busy?: boolean; result?: NeedSuggestion; error?: string }>({})

  /** Asystent wpisu (AI-1): uzupełnia pola z opisu. Nic nie wysyła; użytkownik sprawdza i dodaje sam. */
  async function fillFromText() {
    if (!api.suggestNeed || !title.trim()) return
    setAssist({ busy: true })
    try {
      const result = await api.suggestNeed(userId, title)
      const d = result.draft
      const set = new Set(result.suggested)
      if (set.has('requiredTags')) setChosenTags(d.requiredTags)
      if (set.has('allowedModes')) setModes(d.allowedModes)
      if (set.has('placeId') && d.placeId && places.some((p) => p.id === d.placeId)) setPlaceId(d.placeId)
      if (set.has('earliestAt') || set.has('deadlineAt')) {
        const start = splitIso(d.earliestAt)
        const end = splitIso(d.deadlineAt)
        setDay(end.day)
        setFrom(start.day === end.day ? start.hhmm : '06:00')
        setTo(end.hhmm)
      }
      if (set.has('serviceMinutes')) setService(d.serviceMinutes)
      if (set.has('maxCostGrosz')) setCost(String(d.maxCostGrosz / 100).replace('.', ','))
      setAssist({ result })
    } catch (err) {
      setAssist({ error: (err as Error).message })
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const costZl = Number(cost.replace(',', '.'))
    const next: Errors = {
      title: title.trim() ? undefined : 'Opisz, czego potrzebujesz.',
      modes: modes.length ? undefined : 'Wybierz co najmniej jeden tryb.',
      window: from < to ? undefined : 'Koniec okna musi być po jego początku.',
      cost: Number.isFinite(costZl) && costZl >= 0 && costZl <= 300 ? undefined : 'Podaj kwotę od 0 do 300 zł.',
    }
    setErrors(next)
    if (Object.values(next).some(Boolean)) return
    setBusy(true)
    setError(undefined)
    try {
      const need = await api.createNeed(userId, {
        title,
        requiredTags: chosenTags,
        allowedModes: modes,
        placeId,
        earliestAt: todayAt(from, day),
        deadlineAt: todayAt(to, day),
        serviceMinutes: service,
        maxCostGrosz: Math.round(costZl * 100),
      })
      navigate(`/radar/potrzeba/${need.id}`)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

  const spot = places.find((p) => p.id === placeId)

  return (
    <div className="compose">
      <form className="add-form stack" onSubmit={submit} noValidate>
        {error ? (
          <Notice tone="error" title="Nie udało się dodać potrzeby">
            {error}
          </Notice>
        ) : null}
        <TextAreaField
          label="Czego potrzebujesz?"
          hint="Opisz rezultat, nie musisz znać nazwy narzędzia. Np. „Chcę naprawić spodnie”."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={errors.title}
          required
        />
        {api.suggestNeed ? (
          <div className="stack">
            <div className="actions">
              <Button variant="secondary" onClick={fillFromText} disabled={assist.busy || !title.trim()}>
                {assist.busy ? 'Czytam opis…' : 'Uzupełnij pola z opisu'}
              </Button>
            </div>
            {assist.result ? (
              <Notice tone="success" title={assist.result.suggested.length ? 'Uzupełniono pola z opisu' : 'Nie znalazłem nic do uzupełnienia'}>
                {assist.result.suggested.length
                  ? `Podpowiedź ${assist.result.source === 'llm' ? 'AI' : 'z reguł (bez AI)'}: ${assist.result.suggested
                      .filter((f) => f !== 'title')
                      .map((f) => FIELD_LABEL[f])
                      .join(', ')}. Sprawdź pola poniżej; nic nie zostało jeszcze wysłane.`
                  : 'Wybierz pola ręcznie poniżej.'}
              </Notice>
            ) : null}
            {assist.error ? (
              <Notice tone="warning" title="Asystent nie odpowiedział">
                {assist.error} Wypełnij pola ręcznie.
              </Notice>
            ) : null}
          </div>
        ) : null}

        <fieldset className="plain-fieldset">
          <legend className="field__label">Rodzaj pomocy (opcjonalnie)</legend>
          <p className="field__hint">Ułatwia dopasowanie. Możesz wybrać kilka albo żaden.</p>
          <div className="cluster">
            {tags.map((t) => (
              <ToggleChip key={t} pressed={chosenTags.includes(t)} onClick={() => setChosenTags(toggle(chosenTags, t))}>
                {TAG_LABEL[t] ?? t}
              </ToggleChip>
            ))}
          </div>
        </fieldset>

        <fieldset className="plain-fieldset" aria-describedby={errors.modes ? 'modes-error' : undefined}>
          <legend className="field__label">Jak może się odbyć</legend>
          <p className="field__hint">Po drodze: ktoś zabierze to przy okazji. Razem: skorzystasz z czyjegoś sprzętu lub umiejętności.</p>
          <div className="cluster">
            {(['ALONG', 'TOGETHER'] as Mode[]).map((m) => (
              <ToggleChip key={m} pressed={modes.includes(m)} invalid={Boolean(errors.modes)} onClick={() => setModes(toggle(modes, m))}>
                {MODE_LABEL[m]}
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

        <SelectField label="Dzień" value={String(day)} onChange={(e) => setDay(Number(e.target.value))}>
          <option value="0">Dziś</option>
          <option value="1">Jutro</option>
        </SelectField>
        <div className="add-form__row add-form__row--2">
          <TextField label={`Najwcześniej (${DAY_LABEL[day]})`} type="time" value={from} onChange={(e) => setFrom(e.target.value)} error={errors.window} />
          <TextField label={`Najpóźniej (${DAY_LABEL[day]})`} type="time" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="add-form__row add-form__row--2">
          <TextField
            label="Ile to zajmie (min)"
            hint="Szacunek."
            type="number"
            inputMode="numeric"
            min={1}
            value={service}
            onChange={(e) => setService(e.target.valueAsNumber || 1)}
          />
          <TextField
            label="Koszt zakupu (zł)"
            hint="0, jeśli nic nie trzeba kupować."
            inputMode="decimal"
            value={cost}
            error={errors.cost}
            onChange={(e) => setCost(e.target.value)}
          />
        </div>
        <div className="actions">
          <Button type="submit" disabled={busy}>
            {busy ? 'Dodaję…' : 'Dodaj potrzebę'}
          </Button>
        </div>
      </form>

      <aside className="preview" aria-labelledby="preview-title">
        <h2 id="preview-title" className="preview__label">
          Podgląd potrzeby
        </h2>
        <div className="preview__head">
          <div className="cluster">
            {modes.map((m) => (
              <Tag key={m} tone={MODE_TONE[m]}>
                {MODE_LABEL[m]}
              </Tag>
            ))}
          </div>
          <p className={`preview__title ${title.trim() ? '' : 'preview__title--empty'}`}>{title.trim() || 'Opisz, czego potrzebujesz'}</p>
        </div>
        <CampusMap
          places={places}
          markers={spot ? [{ place: spot, kind: 'need' as const }] : []}
          summary={`Podgląd miejsca: ${spot?.label ?? 'nie wybrano'}.`}
        />
        <dl className="preview__facts">
          <div>
            <dt>Okno</dt>
            <dd>
              {day ? 'jutro ' : ''}
              {from}–{to}
            </dd>
          </div>
          <div>
            <dt>Obsługa</dt>
            <dd>{service} min, szacunek</dd>
          </div>
          <div>
            <dt>Koszt zakupu</dt>
            <dd>{cost.trim() === '' || cost.trim() === '0' ? 'brak' : `${cost} zł`}</dd>
          </div>
          <div>
            <dt>W zamian</dt>
            <dd>nic nie musisz</dd>
          </div>
        </dl>
        <p className="muted">Miejsce to zawsze publiczny punkt kampusu. Nie wpisuj kodów odbioru, haseł ani danych płatniczych.</p>
      </aside>
    </div>
  )
}

export function NewNeed() {
  usePageTitle('Nowa potrzeba')
  const api = useApi()
  const data = useAsync(() => Promise.all([api.listPlaces(), api.listPresets()]), 'places-presets')
  return (
    <div className="page">
      <Link to="/" className="back-link">
        <Icon name="back" size={18} /> Twój dzień
      </Link>
      <header className="page-head">
        <h1>Czego potrzebujesz?</h1>
        <p className="page-head__lead">Potrzeba może czekać pasywnie. Gdy ktoś opublikuje pasujący plan, zobaczysz to w Radarze.</p>
      </header>
      {data.status === 'loading' ? <LoadingState /> : null}
      {data.status === 'error' ? <ErrorState onRetry={data.reload}>{data.error.message}</ErrorState> : null}
      {data.status === 'success' ? <NeedForm places={data.data[0]} presets={data.data[1]} /> : null}
    </div>
  )
}
