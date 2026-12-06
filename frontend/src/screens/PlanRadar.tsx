import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { MODE_LABEL, MODE_TONE, minutes, needsCount, REJECTION_LABEL, time } from '../api/format.ts'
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
          <span className="bundle__est">dodatkowego czasu, szacunek</span>
        </p>
        <dl className="bundle-facts">
          <div>
            <dt>Potrzeby</dt>
            <dd>{needsCount(option.needs.length)}</dd>
          </div>
          <div>
            <dt>{m.plan.mode === 'ALONG' ? 'Trasa' : 'Czas łącznie'}</dt>
            <dd>
              {option.proposedMinutes} min
              <span className="bundle-facts__sub">bez fuzji {option.baselineMinutes} min</span>
            </dd>
          </div>
          <div>
            <dt>Koniec</dt>
            <dd>{time(endOf(option))}</dd>
          </div>
          <div>
            <dt>Limit</dt>
            <dd>+{m.budgetMinutes} min</dd>
          </div>
        </dl>
        {overBudget ? (
          <p className="field__error" role="alert">
            <span aria-hidden="true">! </span>Ten wybór przekracza limit {minutes(m.budgetMinutes)}.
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
                  Z fuzją ({minutes(option.proposedMinutes)}, +{minutes(option.deltaMinutes)})
                </button>
                <button
                  type="button"
                  className="route-compare__btn"
                  aria-pressed={!showFusion}
                  onClick={() => setMapView('base')}
                >
                  Tylko bazowa ({minutes(option.baselineMinutes)})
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
              summary={`Schemat trasy (${showFusion ? 'z fuzją' : 'tylko bazowa'}): bez fuzji ${option.baselineMinutes} min, z fuzją ${option.proposedMinutes} min, dodatkowe przystanki: ${extras.length}. Kolejne kroki są na liście poniżej.`}
            />
            <MapLegend
              items={[
                ...(showFusion ? [{ kind: 'along' as const, label: 'Trasa z fuzją' }] : []),
                { kind: 'base', label: 'Trasa bez fuzji' },
                ...(showFusion ? [{ kind: 'extra' as const, label: 'Dodatkowy przystanek' }] : []),
                ...(outside.length ? [{ kind: 'outside' as const, label: 'Poza trasą' }] : []),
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
function PlanSummary({ planId, budgetMinutes }: { planId: string; budgetMinutes?: number }) {
  const api = useApi()
  const { userId } = useSession()
  const [state, setState] = useState<{ busy?: boolean; result?: PlanExplanation; error?: string }>({})
  if (!api.explainPlan) return null
  const explainPlan = api.explainPlan

  async function load() {
    setState({ busy: true })
    try {
      setState({ result: await explainPlan(userId, planId, budgetMinutes) })
    } catch (err) {
      setState({ error: (err as Error).message })
    }
  }

  if (state.result) {
    return (
      <Notice tone="info" title={state.result.source === 'llm' ? 'W skrócie (opis AI z liczb silnika)' : 'W skrócie (opis silnika)'}>
        {state.result.text}
      </Notice>
    )
  }
  return (
    <div className="actions">
      <Button variant="secondary" onClick={load} disabled={state.busy}>
        {state.busy ? 'Streszczam…' : 'Wyjaśnij w skrócie'}
      </Button>
      {state.error ? <Notice tone="warning">{state.error}</Notice> : null}
    </div>
  )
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
    <Card className="stack">
      <h2>Prawie pasuje</h2>
      <p className="muted">Te osoby potrzebują czegoś podobnego, ale nie tego, co oferujesz. Nie są w dopasowaniach. Możesz najwyżej rozszerzyć plan albo odpuścić.</p>
      <ul role="list" className="rejected">
        {res.data.map((n) => (
          <li key={n.need.id}>
            <p className="rejected__title">
              <PersonName name={n.need.requesterName} affiliation={n.need.requesterAffiliation} />: {n.need.title}
            </p>
            <p>
              <Tag tone="amber">Wymaga uzgodnienia</Tag> <span className="muted">{n.reasons.join(' ')}</span>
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
  usePageTitle(m ? `Radar: ${m.plan.title}` : 'Radar')

  const isHost = m?.plan.hostId === userId
  const candidates = m ? m.alternatives.flatMap((o) => o.needs) : []
  const selected = chosen ?? m?.best?.needs.map((n) => n.id) ?? []
  const overBudget = Boolean(m?.best && m.best.deltaMinutes > m.budgetMinutes)

  async function propose() {
    if (!m) return
    setBusy(true)
    setError(undefined)
    try {
      await api.proposeFusion(userId, m.plan.id, selected, m.budgetMinutes)
      navigate('/fuzje', { state: { proposed: selected.length } })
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
        <Icon name="back" size={18} /> Radar
      </Link>
      {res.status === 'loading' && !m ? (
        <>
          <h1 className="visually-hidden">Radar</h1>
          <LoadingState label="Szukam dopasowań…" lines={5} />
        </>
      ) : null}
      {res.status === 'error' ? (
        <>
          <h1>Radar</h1>
          <ErrorState onRetry={res.reload}>{res.error.message}</ErrorState>
        </>
      ) : null}
      {m ? (
        <>
          {created ? (
            <Notice tone="success" title="Plan opublikowany">
              Szukamy potrzeb, które pasują do tego, co i tak robisz.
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
            <Card className="stack radar__bundle">
              <div className="radar__head">
                <h2>Najlepsza paczka</h2>
                {api.demo ? <Tag tone="amber">Dane przykładowe</Tag> : <Tag tone="green">Wynik silnika</Tag>}
              </div>
              {m.best && isHost && !chosen ? <PlanSummary key={`${m.plan.id}|${m.budgetMinutes}`} planId={m.plan.id} budgetMinutes={budget} /> : null}
              {m.best ? (
                <Bundle m={m} option={m.best} overBudget={overBudget} places={places} />
              ) : (
                <EmptyState title="Na razie nic nie pasuje" level={3} compact>
                  Plan czeka. Gdy pojawi się pasująca potrzeba, zobaczysz ją tutaj.
                </EmptyState>
              )}
              <p className="muted radar__searched">
                Przeszukano {m.searchedCandidates} kandydatów i {m.searchedSubsets} zestawów. To najlepszy wynik w tej puli, nie globalne optimum.
              </p>
            </Card>

            {m.alternatives.length ? (
              <Card className="stack radar__alts">
                <h2>Pojedyncze opcje</h2>
                <p className="muted">Każdą potrzebę możesz wziąć osobno. Zaznaczasz je w sekcji „Twój wybór”.</p>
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
              <Card className="stack radar__why">
                <h2>Dlaczego nie</h2>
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
                              disabled={busy}
                              onClick={() => void allowDetourFor(detourIds)}
                            >
                              Dopuść przystanek: {r.need.servicePlace?.label}
                            </Button>
                          </div>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              </Card>
            ) : null}

            <aside className="stack radar__side" aria-label="Wybór gospodarza">
              {isHost ? (
                <Card className="stack">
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
                    <fieldset className="plain-fieldset">
                      <legend className="field__label">Potrzeby, które bierzesz</legend>
                      {candidates.map((n) => (
                        <CheckboxField
                          key={n.id}
                          label={`${n.requesterName}: ${n.title}`}
                          hint={`+${minutes(n.serviceMinutes)}`}
                          checked={selected.includes(n.id)}
                          onChange={() => setChosen(selected.includes(n.id) ? selected.filter((x) => x !== n.id) : [...selected, n.id])}
                        />
                      ))}
                    </fieldset>
                  ) : null}
                  {error ? <Notice tone="error">{error}</Notice> : null}
                  <Button onClick={() => void propose()} disabled={busy || selected.length === 0 || overBudget} block>
                    {busy ? 'Wysyłam…' : `Zaproponuj fuzję (${needsCount(selected.length)})`}
                  </Button>
                  {m.plan.status === 'OPEN' && api.patchPlan ? (
                    <Button variant="ghost" disabled={busy} onClick={() => void cancelPlan()} block>
                      Anuluj plan
                    </Button>
                  ) : null}
                  <p className="muted">Każda osoba musi się zgodzić. Nie musisz przyjmować żadnej potrzeby.</p>
                </Card>
              ) : (
                <Notice tone="info">Ten plan należy do: {m.plan.hostName}. Wybór potrzeb należy do gospodarza.</Notice>
              )}
              {isHost && api.listNearMisses ? <NearMisses planId={m.plan.id} load={api.listNearMisses} /> : null}
            </aside>
          </div>
        </>
      ) : null}
    </div>
  )
}
