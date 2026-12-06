import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { MODE_LABEL, MODE_TONE, minutes, time } from '../api/format.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { CampusMap } from '../components/domain/CampusMap.tsx'
import { PersonAvatar, PersonName } from '../components/domain/Polsl.tsx'
import { PresetPair, PresetThumb } from '../components/domain/PresetThumb.tsx'
import { RouteView } from '../components/domain/RouteView.tsx'
import { TimelineView } from '../components/domain/TimelineView.tsx'
import { Button, Card, EmptyState, ErrorState, Icon, LoadingState, Notice, Tag } from '../components/ui/index.ts'
import './screens.css'

/** Radar osoby potrzebującej: pasujące plany albo czytelny stan oczekiwania (§4.1). */
export function NeedRadar() {
  const { id = '' } = useParams()
  const api = useApi()
  const { userId } = useSession()
  const navigate = useNavigate()
  const res = useAsync(() => api.getNeedMatches(id, userId), `${id}|${userId}`)
  const placesRes = useAsync(() => api.listPlaces(), 'places')
  const places = placesRes.status === 'success' ? placesRes.data : []
  const m = res.status === 'success' ? res.data : undefined
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  usePageTitle(m ? `Radar: ${m.need.title}` : 'Radar')

  async function cancelNeed() {
    if (!m || !api.cancelNeed) return
    setBusy(true)
    setError(undefined)
    try {
      await api.cancelNeed(userId, m.need.id, m.need.version)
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
      {res.status === 'loading' ? (
        <>
          <h1 className="visually-hidden">Radar</h1>
          <LoadingState label="Szukam planów…" />
        </>
      ) : null}
      {res.status === 'error' ? (
        <>
          <header className="page-head">
            <h1>Radar</h1>
          </header>
          <ErrorState onRetry={res.reload}>{res.error.message}</ErrorState>
        </>
      ) : null}
      {m ? (
        <>
          <header className="page-head">
            <Tag tone="blue">Twoja potrzeba</Tag>
            <h1>{m.need.title}</h1>
            <p className="muted">
              Do {time(m.need.deadlineAt)}, tryb: {m.need.allowedModes.map((x) => MODE_LABEL[x].toLowerCase()).join(' lub ')}
            </p>
            {m.need.status === 'OPEN' && m.need.requesterId === userId && api.cancelNeed ? (
              <div className="radar-hero-actions">
                <Button variant="secondary" className="btn--glass-dark" disabled={busy} onClick={() => void cancelNeed()}>
                  <Icon name="cancel" size={14} />
                  {busy ? 'Anuluję…' : 'Anuluj potrzebę'}
                </Button>
              </div>
            ) : null}
          </header>
          {error ? <Notice tone="error">{error}</Notice> : null}
          {m.plans.length === 0 ? (
            <EmptyState title="Czekamy na pasujący plan" art={<PresetPair a="ksero" b="zakupy" />}>
              Nie pokazujemy sztucznych dopasowań. Gdy ktoś opublikuje plan, w którym da się Ci pomóc, propozycja pojawi się tutaj i w zakładce Fuzje.
            </EmptyState>
          ) : (
            <ul role="list" className="list list--cols need-radar-list">
              {m.plans.map(({ plan, option }) => (
                <li key={plan.id}>
                  <Card className="stack radar-card">
                    <div className="radar__head">
                      <PresetThumb tag={plan.actionTag} mode={plan.mode} size="lg" />
                      <Tag tone={MODE_TONE[plan.mode]}>{MODE_LABEL[plan.mode]}</Tag>
                    </div>
                    <h2 className="person">
                      <PersonAvatar name={plan.hostName} />
                      <span>
                        <PersonName name={plan.hostName} affiliation={plan.hostAffiliation} />: {plan.title}
                      </span>
                    </h2>
                    <p>{option.explanation}</p>
                    <p className="muted">
                      Start {time(plan.startAt)}, {plan.places[0].label}. Dla gospodarza dodatkowo <span className="delta delta--sm">+{minutes(option.deltaMinutes)}</span> (szacunek)
                    </p>
                    {plan.mode === 'ALONG' ? (
                      <>
                        {places.length ? (
                          <CampusMap
                            places={places}
                            lines={[
                              { mode: 'ALONG', stops: plan.places, variant: 'base' },
                              { mode: 'ALONG', stops: option.schedule.map((s) => s.place) },
                            ]}
                            markers={option.schedule.map((s) => ({
                              place: s.place,
                              kind: s.kind === 'EXTRA' ? ('extra' as const) : ('stop' as const),
                            }))}
                            summary={`Trasa planu: ${option.schedule.map((s) => s.place.label).join(', potem ')}.`}
                          />
                        ) : null}
                        <RouteView mode="ALONG" schedule={option.schedule} />
                      </>
                    ) : (
                      <TimelineView
                        schedule={option.schedule}
                        windowEnd={new Date(new Date(plan.baseEndAt).getTime() + plan.extraBudgetMinutes * 60_000).toISOString()}
                      />
                    )}
                    <p className="muted">Gospodarz wybiera, komu pomoże. Gdy Cię wybierze, potwierdzisz to w zakładce Fuzje.</p>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
    </div>
  )
}
