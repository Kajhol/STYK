import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { MODE_LABEL, MODE_TONE } from '../api/format.ts'
import type { Mode, Need, NeedSuggestion, Place, Preset, SuggestionField } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { CampusMap } from '../components/domain/CampusMap.tsx'
import { Button, ErrorState, Icon, LoadingState, Notice, SelectField, Tag, TextAreaField, TextField, ToggleChip } from '../components/ui/index.ts'
import './screens.css'

/** Dzisiejsza (albo jutrzejsza, day = 1) data z godziną „HH:MM” (czas lokalny) jako ISO z offsetem. */
function todayAt(hhmm: string, day = 0, baseNow = new Date()): string {
  const [h, m] = hhmm.split(':').map(Number)
  const d = new Date(baseNow.getTime())
  d.setDate(d.getDate() + day)
  d.setHours(h, m, 0, 0)
  return d.toISOString()
}
const pad = (n: number) => String(n).padStart(2, '0')
const DAY_LABEL = ['dziś', 'jutro'] as const
/** Godzina „HH:MM” i dzień (0 dziś, 1 jutro) z czasu ISO, w strefie przeglądarki. */
function splitIso(iso: string, baseNow = new Date()): { hhmm: string; day: number } {
  const d = new Date(iso)
  const midnight = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const day = Math.round((midnight(d) - midnight(baseNow)) / 86_400_000)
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
/** „HH:MM” za `min` minut oraz informacja, czy okno przeszło przez północ na kolejny dzień. */
function nowPlus(min: number, baseNow = new Date()): { hhmm: string; crossedDay: boolean } {
  const d = new Date(baseNow.getTime() + min * 60_000)
  const crossedDay =
    d.getFullYear() !== baseNow.getFullYear() || d.getMonth() !== baseNow.getMonth() || d.getDate() !== baseNow.getDate()
  return { hhmm: `${pad(d.getHours())}:${pad(d.getMinutes())}`, crossedDay }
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

/** Ile ms po ostatniej literze pytamy asystenta i od ilu znaków (żeby nie strzelać przy każdym klawiszu). */
const ASSIST_DELAY_MS = 600
const ASSIST_MIN_CHARS = 8
const LETTERS = ['A', 'B', 'C']

/** Krótki opis propozycji z jej pól (nie z tekstu LLM): rodzaj pomocy, tryb, miejsce, termin. */
function describe(s: NeedSuggestion, places: Place[], baseNow: Date): string {
  const d = s.draft
  const what = d.requiredTags.length ? d.requiredTags.map((t) => TAG_LABEL[t] ?? t).join(' + ') : 'bez kategorii'
  const how = d.allowedModes.length === 1 ? MODE_LABEL[d.allowedModes[0]].toLowerCase() : 'po drodze lub razem'
  const where = places.find((p) => p.id === d.placeId)?.label
  const end = splitIso(d.deadlineAt, baseNow)
  return [what, how, where, `do ${end.hhmm} ${DAY_LABEL[end.day]}`].filter(Boolean).join(' · ')
}

export type QuickNeedTemplate = {
  title: string
  requiredTags: string[]
  allowedModes: Mode[]
  placeId: string
  handoverPlaceId?: string | null
  serviceMinutes?: number
}

function NeedForm({ places, presets }: { places: Place[]; presets: Preset[] }) {
  const api = useApi()
  const { userId } = useSession()
  const navigate = useNavigate()
  const [baseNow] = useState(() => api.now?.() ?? new Date())
  // Skrót „Znowu: …” albo szybka potrzeba ze Startu: formularz wypełniony, nic nie jest wysyłane.
  const navState = useLocation().state as { template?: Need; quickNeed?: QuickNeedTemplate } | null
  const template = navState?.template
  const quickNeed = navState?.quickNeed
  const [title, setTitle] = useState(template?.title ?? quickNeed?.title ?? '')
  const [chosenTags, setChosenTags] = useState<string[]>(template?.requiredTags ?? quickNeed?.requiredTags ?? [])
  const tags = [...new Set([...presets.flatMap((p) => p.tags), ...chosenTags])]
  const [modes, setModes] = useState<Mode[]>(template?.allowedModes ?? quickNeed?.allowedModes ?? ['ALONG', 'TOGETHER'])
  const [placeId, setPlaceId] = useState(
    () =>
      places.find((p) => p.id === (template?.servicePlace?.id ?? quickNeed?.placeId))?.id ??
      places[0].id,
  )
  const [handoverPlaceId, setHandoverPlaceId] = useState<string>(() => {
    const id = template?.handoverPlace?.id ?? quickNeed?.handoverPlaceId ?? ''
    return id && places.some((p) => p.id === id) ? id : ''
  })
  const defaultEnd = nowPlus(180, baseNow)
  const defaultDay = defaultEnd.crossedDay ? 1 : 0
  const [day, setDay] = useState(defaultDay)
  const [from, setFrom] = useState(() => {
    if (template) {
      const s = splitIso(template.earliestAt, baseNow)
      const nowHhmm = nowPlus(0, baseNow).hhmm
      return s.hhmm > nowHhmm ? s.hhmm : nowHhmm
    }
    return defaultDay === 1 ? '09:00' : nowPlus(0, baseNow).hhmm
  })
  const [to, setTo] = useState(() => {
    if (template) {
      const e = splitIso(template.deadlineAt, baseNow)
      const nowHhmm = nowPlus(0, baseNow).hhmm
      return e.hhmm > nowHhmm ? e.hhmm : nowPlus(180, baseNow).hhmm
    }
    return defaultDay === 1 ? '12:00' : defaultEnd.hhmm
  })
  const [service, setService] = useState(template?.serviceMinutes ?? quickNeed?.serviceMinutes ?? 10)
  const [cost, setCost] = useState('0')
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [assist, setAssist] = useState<{ text?: string; variants?: NeedSuggestion[]; result?: NeedSuggestion; dismissed?: boolean; error?: string }>({})
  const suggestNeed = api.suggestNeed

  // Asystent wpisu (AI-1, rada mentora): po chwili bez pisania pod polem pojawiają się do 3 propozycji
  // A/B/C. Nic nie jest wypełniane, dopóki użytkownik nie kliknie; „×” odrzuca je dla tego opisu.
  useEffect(() => {
    const text = title.trim()
    // Opis ze skrótu „jak ostatnio” jest już rozpisany na pola: nie dokładamy do niego propozycji.
    if (!suggestNeed || text.length < ASSIST_MIN_CHARS || text === template?.title.trim()) return
    let active = true
    const timer = window.setTimeout(() => {
      suggestNeed(userId, text).then(
        (variants) => active && setAssist({ text, variants }),
        (err: Error) => active && setAssist({ text, error: err.message }),
      )
    }, ASSIST_DELAY_MS)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [title, suggestNeed, userId, template])

  /** Wypełnia pola wybraną propozycją. Nic nie wysyła; opis użytkownika zostaje bez zmian. */
  function applySuggestion(result: NeedSuggestion) {
    // Propozycja jest kompletna: ustawiamy wszystkie pola, żeby wybór B po A nie zostawił resztek A.
    const d = result.draft
    const currentNow = api.now?.() ?? new Date()
    setChosenTags(d.requiredTags)
    setModes(d.allowedModes)
    if (d.placeId && places.some((p) => p.id === d.placeId)) setPlaceId(d.placeId)
    setHandoverPlaceId(d.handoverPlaceId && places.some((p) => p.id === d.handoverPlaceId) ? d.handoverPlaceId : '')
    const start = splitIso(d.earliestAt, currentNow)
    const end = splitIso(d.deadlineAt, currentNow)
    setDay(end.day)
    setFrom(start.day === end.day ? start.hhmm : '06:00')
    setTo(end.hhmm)
    setService(d.serviceMinutes)
    setCost(String(d.maxCostGrosz / 100).replace('.', ','))
    setAssist((prev) => ({ ...prev, result }))
  }

  const current = assist.text === title.trim()
  const showVariants = current && assist.variants?.length && !assist.result && !assist.dismissed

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
      const currentNow = api.now?.() ?? new Date()
      const costGrosz = Math.round(costZl * 100)
      const handover = modes.includes('ALONG') && handoverPlaceId && handoverPlaceId !== placeId ? handoverPlaceId : null
      const need = await api.createNeed(userId, {
        title,
        requiredTags: chosenTags,
        allowedModes: modes,
        placeId,
        handoverPlaceId: handover,
        earliestAt: todayAt(from, day, currentNow),
        deadlineAt: todayAt(to, day, currentNow),
        serviceMinutes: service,
        estimatedCostGrosz: costGrosz,
        maxCostGrosz: costGrosz,
      })
      navigate(`/radar/potrzeba/${need.id}`)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

  const spot = places.find((p) => p.id === placeId)
  const handoverSpot = modes.includes('ALONG') && handoverPlaceId ? places.find((p) => p.id === handoverPlaceId) : undefined

  return (
    <div className="compose">
      <form className="add-form stack" onSubmit={submit} noValidate>
        {error ? (
          <Notice tone="error" title="Nie udało się dodać potrzeby">
            {error}
          </Notice>
        ) : null}
        {template ? (
          <Notice tone="info" title="Wypełniono jak ostatnio">
            Te same pola co w „{template.title}”, termin na dziś. Sprawdź i zmień, co trzeba; nic nie zostało jeszcze wysłane.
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
        {suggestNeed ? (
          <div className="stack" aria-live="polite">
            {showVariants ? (
              <div className="stack">
                <p className="field__hint">
                  {assist.variants![0].source === 'llm' ? 'Propozycje AI' : 'Propozycje z reguł (bez AI)'}: wybierz jedną, żeby wypełnić pola, albo
                  odrzuć.
                </p>
                <div className="cluster">
                  {assist.variants!.map((v, i) => (
                    <Button key={LETTERS[i]} variant="secondary" onClick={() => applySuggestion(v)}>
                      {LETTERS[i]}: {describe(v, places, baseNow)}
                    </Button>
                  ))}
                  <Button variant="ghost" onClick={() => setAssist((prev) => ({ ...prev, dismissed: true }))} aria-label="Odrzuć propozycje">
                    <Icon name="cancel" size={16} /> Odrzuć
                  </Button>
                </div>
              </div>
            ) : null}
            {current && assist.result ? (
              <Notice tone="success" title={assist.result.suggested.length ? 'Uzupełniono pola z opisu' : 'Nie znalazłem nic do uzupełnienia'}>
                {assist.result.suggested.length
                  ? `Podpowiedź ${assist.result.source === 'llm' ? 'AI' : 'z reguł (bez AI)'}: ${assist.result.suggested
                      .filter((f) => f !== 'title')
                      .map((f) => FIELD_LABEL[f])
                      .join(', ')}. Sprawdź pola poniżej; nic nie zostało jeszcze wysłane.`
                  : 'Wybierz pola ręcznie poniżej.'}
              </Notice>
            ) : null}
            {current && assist.error ? (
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
        {modes.includes('ALONG') ? (
          <SelectField
            label="Gdzie przekazać? (opcjonalnie)"
            hint="Zostaw puste, jeśli przekazanie ma być w punkcie odbioru."
            value={handoverPlaceId}
            onChange={(e) => setHandoverPlaceId(e.target.value)}
          >
            <option value="">W miejscu odbioru (bez przenoszenia)</option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </SelectField>
        ) : null}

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
          lines={spot && handoverSpot && handoverSpot.id !== spot.id ? [{ mode: 'ALONG', stops: [spot, handoverSpot] }] : []}
          markers={[
            ...(spot ? [{ place: spot, kind: 'need' as const }] : []),
            ...(handoverSpot && handoverSpot.id !== spot?.id ? [{ place: handoverSpot, kind: 'extra' as const }] : []),
          ]}
          onSelectPlace={setPlaceId}
          selectHint="Kliknij budynek na mapie, aby wybrać miejsce."
          summary={`Podgląd miejsca: ${spot?.label ?? 'nie wybrano'}${handoverSpot && handoverSpot.id !== spot?.id ? `, przekazanie: ${handoverSpot.label}` : ''}.`}
        />
        <dl className="preview__facts">
          <div>
            <dt>Okno</dt>
            <dd>
              {day ? 'jutro ' : ''}
              {from}–{to}
            </dd>
          </div>
          {handoverSpot && handoverSpot.id !== spot?.id ? (
            <div>
              <dt>Przekazanie</dt>
              <dd>{handoverSpot.label}</dd>
            </div>
          ) : null}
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
