import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { MODE_LABEL, MODE_PATH, MODE_TONE, minutes, needsCount, REJECTION_LABEL, time } from '../api/format.ts'
import type { MatchOption, NearMiss, Place, PlanExplanation, PlanMatches } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { BudgetSlider } from '../components/domain/BudgetSlider.tsx'
import { CampusMap, MapLegend } from '../components/domain/CampusMap.tsx'
import { PresetThumb } from '../components/domain/PresetThumb.tsx'
import { RouteView } from '../components/domain/RouteView.tsx'
import { TimelineView } from '../components/domain/TimelineView.tsx'
import { TtlCountdown } from '../components/domain/TtlCountdown.tsx'
import { Button, Card, CheckboxField, EmptyState, ErrorState, Icon, LoadingState, Notice, Tag } from '../components/ui/index.ts'
import { PersonName } from '../components/domain/Polsl.tsx'
import './screens.css'

const endOf = (o: MatchOption) => o.schedule[o.schedule.length - 1].endAt

/** Karta najlepszej paczki: liczba potrzeb, delta, czas łączny, koniec (wszystko z API). */
function Bundle({ m, option, overBudget, places }: { m: PlanMatches; option: MatchOption; overBudget: boolean; places: Place[] }) {
  const [mapView, setMapView] = useState<'fusion' | 'base'>('fusion')
  const outside = m.rejected.filter((r) => r.code === 'PLACE_NOT_ALLOWED').flatMap((r) => (r.need.servicePlace ? [r.need.servicePlace] : []))
  const extras = option.schedule.filter((s) => s.kind === 'EXTRA')
  const showFusion = mapView === 'fusion'

  return (
    <div className="bundle">
      <div aria-live="polite" className="stack">
        <p className="bundle__delta">
          <span className="delta">+{minutes(option.deltaMinutes)}</span>
          <span className="bundle__est">tyle dołożysz (szacunkowo)</span>
        </p>
        <dl className="bundle-facts">
          <div>
            <dt>Prośby</dt>
            <dd>{needsCount(option.needs.length)}</dd>
          </div>
          <div>
            <dt>{m.plan.mode === 'ALONG' ? 'Trasa' : 'Czas łącznie'}</dt>
            <dd>
              {option.proposedMinutes} min
              <span className="bundle-facts__sub">normalnie {option.baselineMinutes} min</span>
            </dd>
          </div>
          <div>
            <dt>Skończysz o</dt>
            <dd>{time(endOf(option))}</dd>
          </div>
          <div>
            <dt>Twój zapas</dt>
            <dd>+{m.budgetMinutes} min</dd>
          </div>
        </dl>
        {overBudget ? (
          <p className="field__error" role="alert">
            <span aria-hidden="true">! </span>To się nie mieści w Twoim zapasie ({minutes(m.budgetMinutes)}).
          </p>
        ) : null}
      </div>
      <p>{option.explanation}</p>
      {m.plan.mode === 'ALONG' ? (
        <>
          <div>
            {extras.length > 0 ? (
              <div className="route-compare" role="group" aria-label="Porównanie trasy">
                <button
                  type="button"
                  className="route-compare__btn"
                  aria-pressed={showFusion}
                  onClick={() => setMapView('fusion')}
                >
                  Z przystankami ({minutes(option.proposedMinutes)}, +{minutes(option.deltaMinutes)})
                </button>
                <button
                  type="button"
                  className="route-compare__btn"
                  aria-pressed={!showFusion}
                  onClick={() => setMapView('base')}
                >
                  Normalnie ({minutes(option.baselineMinutes)})
                </button>
              </div>
            ) : null}
            <CampusMap
              places={places}
              lines={
                showFusion
                  ? [
                      { mode: 'ALONG', stops: m.plan.places, variant: 'base' },
                      { mode: 'ALONG', stops: option.schedule.map((s) => s.place) },
                    ]
                  : [{ mode: 'ALONG', stops: m.plan.places, variant: 'base' }]
              }
              markers={[
                ...(showFusion
                  ? option.schedule.map((s) => ({ place: s.place, kind: s.kind === 'EXTRA' ? ('extra' as const) : ('stop' as const) }))
                  : m.plan.places.map((p) => ({ place: p, kind: 'stop' as const }))),
                ...outside.map((p) => ({ place: p, kind: 'outside' as const })),
              ]}
              summary={`Schemat trasy (${showFusion ? 'z przystankami' : 'normalna'}): normalnie ${option.baselineMinutes} min, z przystankami ${option.proposedMinutes} min, przystanki dla innych: ${extras.length}. Kolejne kroki są na liście poniżej.`}
            />
            <MapLegend
              items={[
                ...(showFusion ? [{ kind: 'along' as const, label: 'Z przystankami' }] : []),
                { kind: 'base', label: 'Normalna trasa' },
                ...(showFusion ? [{ kind: 'extra' as const, label: 'Przystanek dla kogoś' }] : []),
                ...(outside.length ? [{ kind: 'outside' as const, label: 'Poza Twoją trasą' }] : []),
              ]}
            />
          </div>
          <RouteView mode={m.plan.mode} schedule={option.schedule} outside={outside} />
        </>
      ) : (
        <TimelineView
          schedule={option.schedule}
          windowEnd={new Date(new Date(m.plan.baseEndAt).getTime() + m.budgetMinutes * 60_000).toISOString()}
        />
      )}
    </div>
  )
}

/** Wynik jednym zdaniem (AI-3) na żądanie: liczby pochodzą z silnika, LLM najwyżej je opowiada. */
function usePlanSummary(planId: string, budgetMinutes?: number) {
  const api = useApi()
  const { userId } = useSession()
  const [state, setState] = useState<{ key?: string; busy?: boolean; result?: PlanExplanation; error?: string }>({})
  const key = `${planId}|${budgetMinutes ?? 'default'}`
  const active = state.key === key ? state : {}
  const explainPlan = api.explainPlan

  async function load() {
    if (!explainPlan) return
    setState({ key, busy: true })
    try {
      setState({ key, result: await explainPlan(userId, planId, budgetMinutes) })
    } catch (err) {
      setState({ key, error: (err as Error).message })
    }
  }

  return { available: Boolean(explainPlan), ...active, load }
}

/**
 * „Prawie pasuje” (AI-4): potrzeby, które silnik odrzucił tylko za podobny, ale inny rodzaj pomocy.
 * Osobna lista, bez minut i bez zaznaczania: to nie jest dopasowanie, najwyżej temat do uzgodnienia.
 */
function NearMisses({ planId, load }: { planId: string; load: (userId: string, planId: string) => Promise<NearMiss[]> }) {
  const { userId } = useSession()
  const res = useAsync(() => load(userId, planId), `near|${planId}|${userId}`)
  if (res.status !== 'success' || res.data.length === 0) return null
  return (
    <Card className="stack radar-card">
      <h2>Prawie pasuje</h2>
      <p className="muted">Te osoby potrzebują czegoś podobnego, ale nie dokładnie tego, co oferujesz, więc nie liczymy ich jako dopasowania. Możesz rozszerzyć plan albo odpuścić.</p>
      <ul role="list" className="rejected">
        {res.data.map((n) => (
          <li key={n.need.id}>
            <p className="rejected__title">
              <PersonName name={n.need.requesterName} affiliation={n.need.requesterAffiliation} />: {n.need.title}
            </p>
            <p>
              <Tag tone="amber">Trzeba by się dogadać</Tag> <span className="muted">{n.reasons.join(' ')}</span>
            </p>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export function PlanRadar() {
  const { id = '' } = useParams()
  const api = useApi()
  const { userId } = useSession()
  const navigate = useNavigate()
  const created = Boolean((useLocation().state as { created?: boolean } | null)?.created)
  const [budget, setBudget] = useState<number>()
  const [chosen, setChosen] = useState<string[]>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const res = useAsync(
    () => api.getPlanMatches(id, { budgetMinutes: budget, needIds: chosen, userId }),
    `${id}|${userId}|${budget}|${chosen?.join(',')}`,
  )
  const placesRes = useAsync(() => api.listPlaces(), 'places')
  const places = placesRes.status === 'success' ? placesRes.data : []
  const m = res.status === 'success' ? res.data : undefined
  usePageTitle(m ? `Moje sprawy: ${m.plan.title}` : 'Moje sprawy')

  const isHost = m?.plan.hostId === userId
  const candidates = m ? m.alternatives.flatMap((o) => o.needs) : []
  const selected = chosen ?? m?.best?.needs.map((n) => n.id) ?? []
  const overBudget = Boolean(m?.best && m.best.deltaMinutes > m.budgetMinutes)
  const summary = usePlanSummary(m?.plan.id ?? id, budget)
  const canExplain = Boolean(m?.best && isHost && !chosen && summary.available)

  async function propose() {
    if (!m) return
    setBusy(true)
    setError(undefined)
    try {
      await api.proposeFusion(userId, m.plan.id, selected, m.budgetMinutes)
      navigate(MODE_PATH[m.plan.mode], { state: { proposed: selected.length } })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  async function allowDetourFor(placeIds: string[]) {
    if (!m || !api.patchPlan) return
    setBusy(true)
    setError(undefined)
    try {
      const current = m.plan.allowedDetourPlaces?.map((p) => p.id) ?? []
      const next = Array.from(new Set([...current, ...placeIds]))
      await api.patchPlan(userId, m.plan.id, { version: m.plan.version, allowedDetourPlaceIds: next })
      res.reload()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function cancelPlan() {
    if (!m || !api.patchPlan) return
    setBusy(true)
    setError(undefined)
    try {
      await api.patchPlan(userId, m.plan.id, { version: m.plan.version, status: 'CANCELLED' })
      navigate('/radar')
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <Link to="/radar" className="back-link">
        <Icon name="back" size={18} /> Moje sprawy
      </Link>
      {res.status === 'loading' && !m ? (
        <>
          <h1 className="visually-hidden">Moje sprawy</h1>
          <LoadingState label="Sprawdzam, kto pasuje…" lines={5} />
        </>
      ) : null}
      {res.status === 'error' ? (
        <>
          <header className="page-head">
            <h1>Moje sprawy</h1>
          </header>
          <ErrorState onRetry={res.reload}>{res.error.message}</ErrorState>
        </>
      ) : null}
      {m ? (
        <>
          {created ? (
            <Notice tone="success" title="Wrzucone!">
              Szukamy osób, którym pomożesz przy okazji tego, co i tak robisz.
            </Notice>
          ) : null}
          <header className="page-head">
            <PresetThumb tag={m.plan.actionTag} mode={m.plan.mode} />
            <div className="cluster">
              <Tag tone={MODE_TONE[m.plan.mode]}>{MODE_LABEL[m.plan.mode]}</Tag>
              <Tag>{m.plan.hostName}</Tag>
            </div>
            <h1>{m.plan.title}</h1>
            <p className="muted">
              {time(m.plan.startAt)}–{time(m.plan.baseEndAt)} · {m.plan.places.map((p) => p.label).join(' → ')}
            </p>
            <TtlCountdown acceptUntil={m.plan.acceptUntil} />
          </header>

          <div className="radar radar--areas">
            <Card className="stack radar__bundle radar-card">
              <div className="radar__head">
                <h2>Najlepiej pasuje</h2>
                <div className="radar__head-actions">
                  {canExplain && !summary.result ? (
                    <Button variant="secondary" className="btn--glass-pill" onClick={() => void summary.load()} disabled={summary.busy}>
                      <Icon name="potential" size={14} />
                      {summary.busy ? 'Streszczam…' : 'Wyjaśnij w skrócie'}
                    </Button>
                  ) : null}
                  {api.demo ? <Tag tone="amber">Dane przykładowe</Tag> : <Tag tone="green">Policzone na żywo</Tag>}
                </div>
              </div>
              {canExplain && summary.result ? (
                <Notice tone="info" title={summary.result.source === 'llm' ? 'W skrócie (opis AI, liczby ze STYK)' : 'W skrócie'}>
                  {summary.result.text}
                </Notice>
              ) : null}
              {canExplain && summary.error ? <Notice tone="warning">{summary.error}</Notice> : null}
              {m.best ? (
                <Bundle m={m} option={m.best} overBudget={overBudget} places={places} />
              ) : (
                <EmptyState title="Na razie nikt nie pasuje" level={3} compact>
                  Plan wisi i czeka. Jak ktoś poprosi o coś, co Ci pasuje, zobaczysz to tutaj.
                </EmptyState>
              )}
              <p className="muted radar__searched">
                Sprawdziliśmy {needsCount(m.searchedCandidates)} (kombinacji: {m.searchedSubsets}). To najlepsze, co jest w tej puli.
              </p>
            </Card>

            {m.alternatives.length ? (
              <Card className="stack radar__alts radar-card">
                <h2>Albo pojedynczo</h2>
                <p className="muted">Każdą prośbę możesz wziąć osobno. Zaznacz je w „Twój wybór”.</p>
                <ul role="list" className="alts">
                  {m.alternatives.map((o) => (
                    <li key={o.needs.map((n) => n.id).join()} className="alt">
                      <span>
                        <PersonName strong name={o.needs[0].requesterName} affiliation={o.needs[0].requesterAffiliation} />: {o.needs[0].title}
                      </span>
                      <span className="alt__delta delta delta--sm">+{minutes(o.deltaMinutes)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}

            {m.rejected.length ? (
              <Card className="stack radar__why radar-card">
                <h2>Tych się nie da, bo…</h2>
                <ul role="list" className="rejected">
                  {m.rejected.map((r) => {
                    const detourIds = [r.need.servicePlace?.id, r.need.handoverPlace?.id].filter(
                      (pid): pid is string => Boolean(pid && !m.plan.places.some((p) => p.id === pid)),
                    )
                    return (
                      <li key={r.need.id}>
                        <p className="rejected__title">
                          <PersonName name={r.need.requesterName} affiliation={r.need.requesterAffiliation} />: {r.need.title}
                        </p>
                        <p>
                          <Tag>{REJECTION_LABEL[r.code]}</Tag> <span className="muted">{r.reason}</span>
                        </p>
                        {r.code === 'PLACE_NOT_ALLOWED' && isHost && m.plan.status === 'OPEN' && api.patchPlan && detourIds.length ? (
                          <div className="actions">
                            <Button
                              variant="secondary"
                              className="btn--glass-pill"
                              disabled={busy}
                              onClick={() => void allowDetourFor(detourIds)}
                            >
                              <Icon name="plus" size={14} />
                              Mogę zajść też do: {r.need.servicePlace?.label}
                            </Button>
                          </div>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              </Card>
            ) : null}

            <aside className="stack radar__side" aria-label="Twój wybór">
              {isHost ? (
                <Card className="stack radar-card radar-card--side">
                  <h2>Twój wybór</h2>
                  <BudgetSlider
                    value={budget ?? m.budgetMinutes}
                    saved={m.plan.extraBudgetMinutes}
                    onChange={(v) => {
                      setBudget(v)
                      setChosen(undefined)
                    }}
                  />
                  {candidates.length ? (
                    <>
                      <hr className="sheet-sep" />
                      <fieldset className="plain-fieldset">
                        <legend className="field__label">Co bierzesz</legend>
                        <div className="sheet-list">
                          {candidates.map((n) => (
                            <CheckboxField
                              key={n.id}
                              label={`${n.requesterName}: ${n.title}`}
                              hint={`+${minutes(n.serviceMinutes)}`}
                              checked={selected.includes(n.id)}
                              onChange={() => setChosen(selected.includes(n.id) ? selected.filter((x) => x !== n.id) : [...selected, n.id])}
                            />
                          ))}
                        </div>
                      </fieldset>
                    </>
                  ) : null}
                  {error ? <Notice tone="error">{error}</Notice> : null}
                  <div className="radar-side__actions">
                    <Button onClick={() => void propose()} disabled={busy || selected.length === 0 || overBudget} block>
                      {busy ? 'Wysyłam…' : `Wyślij propozycję (${needsCount(selected.length)})`}
                    </Button>
                    {m.plan.status === 'OPEN' && api.patchPlan ? (
                      <Button variant="ghost" className="btn--danger-soft" disabled={busy} onClick={() => void cancelPlan()} block>
                        Anuluj plan
                      </Button>
                    ) : null}
                  </div>
                  <p className="muted radar-side__note">Rezerwujemy dopiero, gdy każda osoba kliknie „tak”.</p>
                </Card>
              ) : (
                <Notice tone="info">To plan osoby {m.plan.hostName}. Tylko {m.plan.hostName} wybiera, komu pomoże.</Notice>
              )}
              {isHost && api.listNearMisses ? <NearMisses planId={m.plan.id} load={api.listNearMisses} /> : null}
            </aside>
          </div>
        </>
      ) : null}
    </div>
  )
}
