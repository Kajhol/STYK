import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { ApiError } from '../api/services.ts'
import type { Capability, Mode, OfferHints, Place, Preset, PresetId } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { ModePicker } from '../components/domain/ModePicker.tsx'
import { CampusMap } from '../components/domain/CampusMap.tsx'
import { PresetThumb } from '../components/domain/PresetThumb.tsx'
import { RouteEditor } from '../components/domain/RouteEditor.tsx'
import { Button, CheckboxField, ErrorState, Icon, LoadingState, Notice, SelectField, Tag, TextField, ToggleChip } from '../components/ui/index.ts'
import { MODE_LABEL, MODE_TONE } from '../api/format.ts'
import './screens.css'

const minutesFromNow = (n: number, baseNow: Date) => new Date(baseNow.getTime() + n * 60_000).toISOString()
const addMinutes = (iso: string, n: number) => new Date(new Date(iso).getTime() + n * 60_000).toISOString()

/** Together: ile trwa bazowa czynność gospodarza (backend: koniec po starcie, najwyżej 12 godz.). */
const DURATION_MIN = 5
const DURATION_MAX = 720

type FormErrors = { title?: string; budget?: string; route?: string; duration?: string; caps?: string; maxCost?: string }

/** Pola z 400 VALIDATION (`details.fields`) → pola formularza. */
const SERVER_FIELDS: Record<string, keyof FormErrors> = {
  title: 'title',
  extra_budget_minutes: 'budget',
  place_ids: 'route',
  base_end_at: 'duration',
  capability_tags: 'caps',
  max_cost_grosz: 'maxCost',
}

/** Zdolności do wyboru: z wybranego presetu, a bez szablonu z presetów w tym samym trybie (katalog serwera). */
function offeredCapabilities(presets: Preset[], preset: Preset | undefined, mode: Mode): Capability[] {
  if (preset) return preset.capabilities
  const seen = new Map<string, Capability>()
  for (const p of presets) {
    if (p.mode !== mode) continue
    for (const c of p.capabilities) if (!seen.has(c.tag)) seen.set(c.tag, c)
  }
  return [...seen.values()]
}

const CONDITIONS = [
  'Spotkanie tylko w miejscu publicznym',
  'Bez wykładania pieniędzy (rzeczy opłacone wcześniej)',
  'Bez dokumentów poufnych, kodów i haseł',
]

function PlanForm({ presets, places, initial }: { presets: Preset[]; places: Place[]; initial?: Preset }) {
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
  const [duration, setDuration] = useState(45)
  const [maxRequests, setMaxRequests] = useState(3)
  const [maxCostZl, setMaxCostZl] = useState(initial?.id === 'zakupy' ? '30' : '0')
  const [caps, setCaps] = useState<string[]>(initial?.capabilities.map((c) => c.tag) ?? [])
  const [conditions, setConditions] = useState<string[]>(CONDITIONS)
  const [placeId, setPlaceId] = useState(initial?.placeIds[0] ?? places[0].id)
  const [route, setRoute] = useState<string[]>(initial?.mode === 'ALONG' ? initial.placeIds : ['akademik', 'wydzial'])
  const [detours, setDetours] = useState<string[]>([])
  const [errors, setErrors] = useState<FormErrors>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  /** Zasoby dodane z podpowiedzi asystenta (AI-2); każdy zatwierdził gospodarz. */
  const [extraCaps, setExtraCaps] = useState<(Capability & { reason: string })[]>([])
  const [hints, setHints] = useState<{ busy?: boolean; result?: OfferHints; error?: string }>({})

  /** Ukryte zasoby (AI-2): podpowiedzi tylko do decyzji gospodarza, nic nie dodaje się samo. */
  async function askForHints() {
    if (!api.suggestOffers || !title.trim()) return
    setHints({ busy: true })
    try {
      const result = await api.suggestOffers(userId, title, presetId || undefined, caps)
      setHints({ result })
    } catch (err) {
      setHints({ error: (err as Error).message })
    }
  }
  function decideHint(tag: string, add: boolean) {
    const hint = hints.result?.hints.find((h) => h.tag === tag)
    if (!hint || !hints.result) return
    if (add) {
      setExtraCaps([...extraCaps, hint])
      setCaps([...caps, hint.tag])
    }
    setHints({ result: { ...hints.result, hints: hints.result.hints.filter((h) => h.tag !== tag) } })
  }

  function applyPreset(id: PresetId | '') {
    setPresetId(id)
    setExtraCaps([])
    setHints({})
    setDetours([])
    setMaxCostZl(id === 'zakupy' ? '30' : '0')
    const p = presets.find((x) => x.id === id)
    if (!p) return
    setMode(p.mode)
    setTitle(p.title)
    setCaps(p.capabilities.map((c) => c.tag))
    if (p.mode === 'ALONG') setRoute(p.placeIds)
    else setPlaceId(p.placeIds[0])
  }

  function changeMode(next: Mode) {
    setMode(next)
    // Gotowa czynność ma swój tryb; po zmianie trybu plan staje się planem bez szablonu.
    if (preset && preset.mode !== next) setPresetId('')
  }

  // Do wyboru: zdolności presetu (albo presetów tego trybu) plus zatwierdzone podpowiedzi asystenta (AI-2).
  const offered = [
    ...offeredCapabilities(presets, preset, mode),
    ...extraCaps,
  ].filter((c, i, all) => all.findIndex((x) => x.tag === c.tag) === i)
  const chosenCaps = caps.filter((tag) => offered.some((c) => c.tag === tag))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const costZl = Number(maxCostZl.replace(',', '.'))
    const next: FormErrors = {
      title: title.trim() ? undefined : 'Napisz, co i tak robisz.',
      budget: budget >= 0 && budget <= 60 ? undefined : 'Limit od 0 do 60 minut.',
      route: mode === 'ALONG' && route.length < 2 ? 'Trasa potrzebuje co najmniej dwóch punktów.' : undefined,
      duration:
        mode === 'TOGETHER' && !(duration >= DURATION_MIN && duration <= DURATION_MAX)
          ? `Od ${DURATION_MIN} do ${DURATION_MAX} minut.`
          : undefined,
      caps: chosenCaps.length ? undefined : 'Wybierz, w czym możesz pomóc.',
      maxCost: Number.isFinite(costZl) && costZl >= 0 && costZl <= 1000 ? undefined : 'Podaj kwotę od 0 do 1000 zł.',
    }
    setErrors(next)
    if (Object.values(next).some(Boolean)) return
    setBusy(true)
    setError(undefined)
    try {
      const startAt = minutesFromNow(inMinutes, api.now?.() ?? new Date())
      const allowedDetourPlaceIds = mode === 'ALONG' ? detours.filter((id) => !route.includes(id)) : []
      const plan = await api.createPlan(userId, {
        mode,
        presetId: presetId || undefined,
        title,
        startAt,
        baseEndAt: mode === 'TOGETHER' ? addMinutes(startAt, duration) : undefined,
        placeIds: mode === 'ALONG' ? route : [placeId],
        allowedDetourPlaceIds,
        capabilityTags: chosenCaps,
        extraBudgetMinutes: budget,
        ttlMinutes: ttl,
        maxRequests,
        maxCostGrosz: Math.round(costZl * 100),
        conditions,
      })
      navigate(`/radar/plan/${plan.id}`, { state: { created: true } })
    } catch (err) {
      const fields = err instanceof ApiError ? (err.details?.fields as Record<string, string> | undefined) : undefined
      if (fields) {
        const mapped: FormErrors = {}
        for (const [name, message] of Object.entries(fields)) {
          const key = SERVER_FIELDS[name]
          if (key) mapped[key] = message
        }
        setErrors(mapped)
      }
      setError((err as Error).message)
      setBusy(false)
    }
  }

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

  const byId = (id: string) => places.find((p) => p.id === id)
  const routePlaces = route.map(byId).filter((p): p is Place => Boolean(p))
  const detourChoices = places.filter((p) => !route.includes(p.id) && (!p.id.startsWith('b') || detours.includes(p.id)))
  const spot = byId(placeId)

  return (
    <div className="compose">
      <form className="add-form stack" onSubmit={submit} noValidate>
        {error ? (
          <Notice tone="error" title="Nie udało się opublikować planu">
            {error}
          </Notice>
        ) : null}
        <SelectField
          label="Gotowa czynność"
          hint="Podpowie tryb, trasę i to, czym możesz się podzielić."
          value={presetId}
          onChange={(e) => applyPreset(e.target.value as PresetId | '')}
        >
          <option value="">Bez szablonu</option>
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </SelectField>
        <ModePicker value={mode} onChange={changeMode} />
        <TextField label="Co robisz?" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} required />
        {api.suggestOffers ? (
          <section className="stack" aria-labelledby="hints-title">
            <h2 id="hints-title" className="visually-hidden">
              Podpowiedzi zasobów
            </h2>
            <div className="actions">
              <Button variant="secondary" onClick={askForHints} disabled={hints.busy || !title.trim()}>
                {hints.busy ? 'Szukam…' : 'Co jeszcze mogę zaoferować?'}
              </Button>
            </div>
            {hints.result && hints.result.hints.length === 0 ? (
              <Notice tone="info" title="Brak nowych podpowiedzi">
                Twój plan ma już wszystko, co pasuje do opisu.
              </Notice>
            ) : null}
            {hints.result?.hints.map((h) => (
              <Notice
                key={h.tag}
                tone="info"
                title={`${h.label} (podpowiedź ${hints.result?.source === 'llm' ? 'AI' : 'z reguł'})`}
                action={
                  <div className="cluster">
                    <Button variant="secondary" onClick={() => decideHint(h.tag, true)} aria-label={`Dodaj: ${h.label}`}>
                      Dodaj
                    </Button>
                    <Button variant="ghost" onClick={() => decideHint(h.tag, false)} aria-label={`Pomiń: ${h.label}`}>
                      Pomiń
                    </Button>
                  </div>
                }
              >
                {h.reason}
              </Notice>
            ))}
            {hints.error ? (
              <Notice tone="warning" title="Asystent nie odpowiedział">
                {hints.error}
              </Notice>
            ) : null}
          </section>
        ) : null}

        {mode === 'ALONG' ? (
          <>
            <RouteEditor places={places} value={route} onChange={setRoute} error={errors.route} />
            {detourChoices.length ? (
              <fieldset className="plain-fieldset">
                <legend className="field__label">Dopuszczalne odbicia po drodze (opcjonalnie)</legend>
                <p className="field__hint">Punkty spoza trasy bazowej, na które możesz zajrzeć w limicie czasu.</p>
                <div className="cluster">
                  {detourChoices.map((p) => (
                    <ToggleChip key={p.id} pressed={detours.includes(p.id)} onClick={() => setDetours(toggle(detours, p.id))}>
                      {p.label}
                    </ToggleChip>
                  ))}
                </div>
              </fieldset>
            ) : null}
          </>
        ) : (
          <SelectField label="Miejsce (publiczny punkt)" value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </SelectField>
        )}

        {offered.length ? (
          <fieldset className="plain-fieldset" aria-describedby={errors.caps ? 'caps-error' : undefined}>
            <legend className="field__label">Czym się dzielisz</legend>
            {offered.map((c) => (
              <CheckboxField
                key={c.tag}
                label={c.label}
                hint={c.conditions}
                checked={caps.includes(c.tag)}
                onChange={() => setCaps(toggle(caps, c.tag))}
              />
            ))}
            {errors.caps ? (
              <p id="caps-error" className="field__error" role="alert">
                <span aria-hidden="true">! </span>
                {errors.caps}
              </p>
            ) : null}
          </fieldset>
        ) : null}

        <div className="add-form__row">
          <TextField
            label="Start za (min)"
            type="number"
            inputMode="numeric"
            min={0}
            step={5}
            value={inMinutes}
            onChange={(e) => setInMinutes(e.target.valueAsNumber || 0)}
          />
          {mode === 'TOGETHER' ? (
            <TextField
              label="Ile potrwa Twoja czynność (min)"
              hint="Kolejne osoby dołączają po jej końcu, jedna po drugiej."
              type="number"
              inputMode="numeric"
              min={DURATION_MIN}
              max={DURATION_MAX}
              step={5}
              value={duration}
              error={errors.duration}
              onChange={(e) => setDuration(e.target.valueAsNumber)}
            />
          ) : null}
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
          <TextField
            label="Dołączanie przez (min)"
            hint="TTL, domyślnie 15."
            type="number"
            inputMode="numeric"
            min={5}
            max={240}
            step={5}
            value={ttl}
            onChange={(e) => setTtl(e.target.valueAsNumber || 15)}
          />
        </div>
        <div className="add-form__row add-form__row--2">
          <SelectField label="Ile osób najwyżej" value={maxRequests} onChange={(e) => setMaxRequests(Number(e.target.value))}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Limit wydatków przy okazji (zł)"
            hint="0, jeśli tylko odbierasz opłacone rzeczy."
            inputMode="decimal"
            value={maxCostZl}
            error={errors.maxCost}
            onChange={(e) => setMaxCostZl(e.target.value)}
          />
        </div>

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

      <aside className="preview" aria-labelledby="preview-title">
        <h2 id="preview-title" className="preview__label">
          Podgląd planu
        </h2>
        {presetId ? <PresetThumb tag={presetId} mode={mode} size="lg" /> : null}
        <div className="preview__head">
          <Tag tone={MODE_TONE[mode]}>{MODE_LABEL[mode]}</Tag>
          <p className={`preview__title ${title.trim() ? '' : 'preview__title--empty'}`}>{title.trim() || 'Napisz, co i tak robisz'}</p>
        </div>
        <CampusMap
          places={places}
          lines={mode === 'ALONG' && routePlaces.length > 1 ? [{ mode: 'ALONG', stops: routePlaces }] : []}
          markers={
            mode === 'ALONG'
              ? routePlaces.map((p) => ({ place: p, kind: 'stop' as const }))
              : spot
                ? [{ place: spot, kind: 'together' as const }]
                : []
          }
          onSelectPlace={(id) => {
            if (mode === 'ALONG') setRoute((prev) => toggle(prev, id))
            else setPlaceId(id)
          }}
          selectHint={
            mode === 'ALONG'
              ? 'Kliknij budynek na mapie, aby dodać lub usunąć punkt z trasy.'
              : 'Kliknij budynek na mapie, aby wybrać miejsce.'
          }
          summary={
            mode === 'ALONG'
              ? `Podgląd trasy: ${routePlaces.map((p) => p.label).join(', potem ') || 'brak punktów'}.`
              : `Podgląd miejsca: ${spot?.label ?? 'nie wybrano'}.`
          }
          emptyHint="Dodaj punkty trasy"
        />
        <dl className="preview__facts">
          <div>
            <dt>Start</dt>
            <dd>za {inMinutes} min</dd>
          </div>
          {mode === 'TOGETHER' ? (
            <div>
              <dt>Twoja czynność</dt>
              <dd>{Number.isFinite(duration) ? duration : 0} min</dd>
            </div>
          ) : null}
          <div>
            <dt>Limit</dt>
            <dd>
              <span className="delta delta--sm">+{Number.isFinite(budget) ? budget : 0} min</span>
            </dd>
          </div>
          <div>
            <dt>Dołączanie</dt>
            <dd>przez {ttl} min</dd>
          </div>
          <div>
            <dt>Najwyżej</dt>
            <dd>
              {maxRequests} {maxRequests === 1 ? 'osoba' : 'osoby'}
            </dd>
          </div>
          {Number(maxCostZl.replace(',', '.')) > 0 ? (
            <div>
              <dt>Limit wydatków</dt>
              <dd>{maxCostZl} zł</dd>
            </div>
          ) : null}
        </dl>
      </aside>
    </div>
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
        <Icon name="back" size={18} /> Twój dzień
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
