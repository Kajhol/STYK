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
import { Button, CheckboxField, ErrorState, Icon, LoadingState, Notice, SegmentedField, SelectField, StepperField, Tag, TextField, ToggleChip } from '../components/ui/index.ts'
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

/** Najpierw codzienne czynności, niszowe (ksero, szycie) na końcu: przykłady mają pasować większości studentów. */
const PRESET_ORDER = ['zakupy', 'wydzial', 'nauka', 'gotowanie', 'ksero', 'szycie']
const presetRank = (id: string) => (PRESET_ORDER.includes(id) ? PRESET_ORDER.indexOf(id) : PRESET_ORDER.length)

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
      budget: budget >= 0 && budget <= 60 ? undefined : 'Od 0 do 60 minut.',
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
    <div className="composer-stage">
      {/* Pełnowymiarowe płótno mapy 3D pod pływającym szklanym arkuszem (prawdziwe załamanie szkła jak w Apple Maps) */}
      <div className="composer-stage__map">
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
              ? 'Kliknij budynek na mapie, aby dodać lub usunąć punkt.'
              : 'Kliknij budynek na mapie, aby wybrać miejsce.'
          }
          summary={
            mode === 'ALONG'
              ? `Podgląd trasy: ${routePlaces.map((p) => p.label).join(', potem ') || 'brak punktów'}.`
              : `Podgląd miejsca: ${spot?.label ?? 'nie wybrano'}.`
          }
          emptyHint="Kliknij budynki na mapie, aby ułożyć trasę"
          desktopPanX={17}
        />
        <div className="map-hud" aria-hidden="true">
          <Tag tone={MODE_TONE[mode]}>{MODE_LABEL[mode]}</Tag>
          <span>{mode === 'ALONG' ? `${routePlaces.length} pkt` : `${Number.isFinite(duration) ? duration : 0} min`}</span>
          <span className="map-hud__dot" />
          <span className="map-hud__delta">+{Number.isFinite(budget) ? budget : 0} min</span>
          <span className="map-hud__dot" />
          <span>za {inMinutes} min</span>
        </div>
      </div>

      {/* Jeden pływający szklany arkusz iOS Liquid Glass — bez zagnieżdżonych kart i bez nadtytułów */}
      <form className="glass-sheet" onSubmit={submit} noValidate>
        <div className="glass-sheet__grabber" aria-hidden="true" />
        <div className="glass-sheet__body">
          {error ? (
            <Notice tone="error" title="Nie udało się wrzucić planu">
              {error}
            </Notice>
          ) : null}

          <div className="preset-rail" role="group" aria-label="Gotowa czynność">
            <button type="button" className="preset-pill" aria-pressed={presetId === ''} onClick={() => applyPreset('')}>
              <span className="preset-pill__dot" aria-hidden="true" />
              <span>Coś innego</span>
            </button>
            {[...presets].sort((a, b) => presetRank(a.id) - presetRank(b.id)).map((p) => (
              <button
                key={p.id}
                type="button"
                className="preset-pill"
                aria-pressed={presetId === p.id}
                onClick={() => applyPreset(p.id)}
              >
                <PresetThumb tag={p.id} mode={p.mode} size="sm" />
                <span>{p.label}</span>
              </button>
            ))}
          </div>

          <div className="composer-title-wrap" data-invalid={errors.title ? 'true' : undefined}>
            {presetId ? <PresetThumb tag={presetId} mode={mode} size="sm" /> : null}
            <div className="composer-title-field">
              <label htmlFor="plan-title-input" className="visually-hidden">
                Co robisz? (wymagane)
              </label>
              <input
                id="plan-title-input"
                type="text"
                className="composer-title"
                placeholder="Co i tak dziś robisz?"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-invalid={errors.title ? true : undefined}
                aria-describedby={errors.title ? 'plan-title-err' : undefined}
                required
              />
              {errors.title ? (
                <p id="plan-title-err" className="field__error" role="alert">
                  <span aria-hidden="true">! </span>
                  {errors.title}
                </p>
              ) : null}
            </div>
          </div>

          <ModePicker value={mode} onChange={changeMode} legend="Jak ktoś może się podpiąć?" />

          {api.suggestOffers ? (
            <section className="stack" aria-labelledby="hints-title">
              <h2 id="hints-title" className="visually-hidden">
                Podpowiedzi zasobów
              </h2>
              <button
                type="button"
                className="inline-assist-btn"
                onClick={askForHints}
                disabled={hints.busy || !title.trim()}
              >
                <Icon name="potential" size={16} />
                <span>{hints.busy ? 'Szukam pomysłów…' : 'Co jeszcze mogę zaoferować?'}</span>
              </button>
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

          <hr className="sheet-sep" />

          {mode === 'ALONG' ? (
            <>
              <RouteEditor places={places} value={route} onChange={setRoute} error={errors.route} />
              {detourChoices.length ? (
                <fieldset className="plain-fieldset">
                  <legend className="field__label">Gdzie jeszcze możesz zajść? (opcjonalnie)</legend>
                  <p className="field__hint">Miejsca obok trasy, do których skoczysz, jeśli zmieści się to w Twoich minutach.</p>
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
            <SelectField label="Gdzie? (tylko miejsca publiczne)" value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </SelectField>
          )}

          {offered.length ? (
            <>
              <hr className="sheet-sep" />
              <fieldset className="plain-fieldset" aria-describedby={errors.caps ? 'caps-error' : undefined}>
                <legend className="field__label">W czym możesz pomóc</legend>
                <div className="sheet-list">
                  {offered.map((c) => (
                    <CheckboxField
                      key={c.tag}
                      label={c.label}
                      hint={c.conditions}
                      checked={caps.includes(c.tag)}
                      onChange={() => setCaps(toggle(caps, c.tag))}
                    />
                  ))}
                </div>
                {errors.caps ? (
                  <p id="caps-error" className="field__error" role="alert">
                    <span aria-hidden="true">! </span>
                    {errors.caps}
                  </p>
                ) : null}
              </fieldset>
            </>
          ) : null}

          <hr className="sheet-sep" />

          <div className="sheet-list">
            <StepperField
              label="Startujesz za"
              value={inMinutes}
              onChangeValue={(v) => setInMinutes(Number.isFinite(v) ? v : 0)}
              min={0}
              max={240}
              step={5}
              unit="min"
            />
            {mode === 'TOGETHER' ? (
              <StepperField
                label="Ile Ci to zajmie"
                hint="Inni dołączają po kolei, gdy skończysz."
                value={duration}
                onChangeValue={setDuration}
                min={DURATION_MIN}
                max={DURATION_MAX}
                step={5}
                unit="min"
                error={errors.duration}
              />
            ) : null}
            <StepperField
              label="Ile minut możesz dorzucić"
              hint="Nie przekroczymy tego ani o minutę."
              value={budget}
              onChangeValue={setBudget}
              min={0}
              max={60}
              step={2}
              unit="min"
              error={errors.budget}
            />
            <StepperField
              label="Zapisy otwarte przez"
              hint="Potem nikt nowy już nie dołączy."
              value={ttl}
              onChangeValue={(v) => setTtl(Number.isFinite(v) ? v : 15)}
              min={5}
              max={240}
              step={5}
              unit="min"
            />
            <SegmentedField
              label="Ile osób najwyżej"
              value={maxRequests}
              onChange={setMaxRequests}
              options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))}
            />
            <TextField
              label="Ile możesz wyłożyć na czyjeś zakupy (zł)"
              hint="0, jeśli tylko odbierasz coś już opłaconego."
              inputMode="decimal"
              value={maxCostZl}
              error={errors.maxCost}
              onChange={(e) => setMaxCostZl(e.target.value)}
            />
          </div>

          <hr className="sheet-sep" />

          <fieldset className="plain-fieldset">
            <legend className="field__label">Twoje zasady</legend>
            <div className="sheet-list">
              {CONDITIONS.map((c) => (
                <CheckboxField key={c} label={c} checked={conditions.includes(c)} onChange={() => setConditions(toggle(conditions, c))} />
              ))}
            </div>
          </fieldset>
        </div>

        <div className="glass-sheet__footer">
          <Button type="submit" block disabled={busy}>
            {busy ? 'Wrzucam…' : 'Wrzuć plan'}
          </Button>
        </div>
      </form>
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
        <p className="page-head__lead">Wrzuć to, a pokażemy, komu możesz przy okazji pomóc. Ty decydujesz, ile minut dorzucasz i kogo bierzesz.</p>
      </header>
      {data.status === 'loading' ? <LoadingState /> : null}
      {data.status === 'error' ? <ErrorState onRetry={data.reload}>{data.error.message}</ErrorState> : null}
      {data.status === 'success' ? (
        <PlanForm presets={data.data[0]} places={data.data[1]} initial={data.data[0].find((p) => p.id === params.get('preset'))} />
      ) : null}
    </div>
  )
}
