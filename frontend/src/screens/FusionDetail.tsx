import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { DECISION_LABEL, MODE_LABEL, MODE_TONE, money, range, STATUS_LABEL, STATUS_TONE, minutes } from '../api/format.ts'
import type { Assignment, Place } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { Button, ButtonLink, Card, ErrorState, Icon, LoadingState, Notice, Tag } from '../components/ui/index.ts'
import { PresetThumb } from '../components/domain/PresetThumb.tsx'
import { StatusIcon } from '../components/domain/StatusIcon.tsx'
import { CampusMap, MapLegend } from '../components/domain/CampusMap.tsx'
import './screens.css'

/** Gdzie to się dzieje: trasa gospodarza i punkt tej potrzeby (żółty), albo miejsce wspólnej czynności. */
function FusionMap({ a, places }: { a: Assignment; places: Place[] }) {
  const at = a.need.handoverPlace ?? a.need.servicePlace
  const along = a.plan.mode === 'ALONG'
  return (
    <div>
      <CampusMap
        places={places}
        lines={along ? [{ mode: 'ALONG', stops: a.plan.places }] : []}
        markers={[
          ...a.plan.places.map((p) => ({ place: p, kind: along ? ('stop' as const) : ('together' as const) })),
          ...(at ? [{ place: at, kind: 'extra' as const }] : []),
        ]}
        summary={`Schemat: ${along ? `trasa ${a.plan.places.map((p) => p.label).join(', potem ')}` : `miejsce ${a.plan.places[0]?.label}`}${at ? `, punkt tej potrzeby: ${at.label}` : ''}.`}
      />
      <MapLegend
        items={[
          along ? { kind: 'along', label: 'Trasa gospodarza' } : { kind: 'together', label: 'Miejsce wspólnej czynności' },
          { kind: 'extra', label: 'Punkt tej potrzeby' },
        ]}
      />
    </div>
  )
}

export function FusionDetail() {
  const { id = '' } = useParams()
  const api = useApi()
  const { userId } = useSession()
  const res = useAsync(() => api.getAssignment(id), id)
  const [override, setOverride] = useState<Assignment>()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'success' | 'info' | 'error'; text: string }>()
  const a = override ?? (res.status === 'success' ? res.data : undefined)
  const places = useAsync(() => api.listPlaces(), 'places')
  usePageTitle(a ? a.need.title : 'Fuzja')

  const host = a?.plan.hostId === userId
  const party = a && (host || a.need.requesterId === userId)
  const myDecision = a ? (host ? a.hostDecision : a.requesterDecision) : 'PENDING'
  const iConfirmed = a ? Boolean(host ? a.hostConfirmedAt : a.requesterConfirmedAt) : false

  async function run(label: string, fn: () => Promise<Assignment>, ok: (x: Assignment) => string) {
    setBusy(true)
    setMsg(undefined)
    try {
      const next = await fn()
      setOverride(next)
      setMsg({ tone: 'success', text: ok(next) })
    } catch (err) {
      setMsg({ tone: 'error', text: `${label}: ${(err as Error).message}` })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <Link to="/fuzje" className="back-link">
        <Icon name="back" size={18} /> Fuzje
      </Link>
      {res.status === 'loading' && !a ? (
        <>
          <h1 className="visually-hidden">Fuzja</h1>
          <LoadingState lines={5} />
        </>
      ) : null}
      {res.status === 'error' && !a ? (
        <>
          <h1>Fuzja</h1>
          <ErrorState onRetry={res.reload}>{res.error.message}</ErrorState>
        </>
      ) : null}
      {a ? (
        <>
          <header className="page-head">
            <PresetThumb tag={a.plan.actionTag} mode={a.plan.mode} />
            <div className="cluster">
              <Tag tone={STATUS_TONE[a.status]}>
                <StatusIcon status={a.status} /> {STATUS_LABEL[a.status]}
              </Tag>
              <Tag tone={MODE_TONE[a.plan.mode]}>{MODE_LABEL[a.plan.mode]}</Tag>
            </div>
            <h1>{a.need.title}</h1>
            <p className="page-head__lead">
              {a.plan.hostName} pomaga przy okazji: „{a.plan.title}”.
            </p>
          </header>

          <div className="detail">
            <Card className="stack">
              <h2>Kto, co, gdzie, kiedy</h2>
              {places.status === 'success' ? <FusionMap a={a} places={places.data} /> : null}
              <dl className="facts">
                <div>
                  <dt>Gospodarz</dt>
                  <dd>{a.plan.hostName}{host ? ' (Ty)' : ''}</dd>
                </div>
                <div>
                  <dt>Potrzebuje</dt>
                  <dd>{a.need.requesterName}{!host && party ? ' (Ty)' : ''}</dd>
                </div>
                <div>
                  <dt>Kiedy</dt>
                  <dd>{range(a.proposedStartAt, a.proposedEndAt)}</dd>
                </div>
                <div>
                  <dt>Gdzie</dt>
                  <dd>
                    {a.need.servicePlace?.label}
                    {a.need.handoverPlace ? `, przekazanie: ${a.need.handoverPlace.label}` : ''}
                  </dd>
                </div>
                <div>
                  <dt>Dodatkowy czas gospodarza</dt>
                  <dd>{minutes(a.extraMinutes)} (szacunek)</dd>
                </div>
                <div>
                  <dt>Koszt</dt>
                  <dd>{a.estimatedCostGrosz ? money(a.estimatedCostGrosz) : 'Bez wydatków gospodarza'}</dd>
                </div>
              </dl>
              {a.plan.conditions.length ? (
                <>
                  <h3>Warunki</h3>
                  <ul className="bullets">
                    {a.plan.conditions.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </>
              ) : null}
            </Card>

            <aside className="stack detail__aside" aria-label="Zgody i działania">
              <Card className="stack">
                <h2>Zgody</h2>
                <ul role="list" className="decisions">
                  <li>
                    <strong>{a.plan.hostName}</strong>: {DECISION_LABEL[a.hostDecision]}
                  </li>
                  <li>
                    <strong>{a.need.requesterName}</strong>: {DECISION_LABEL[a.requesterDecision]}
                  </li>
                </ul>
                <div aria-live="polite">{msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}</div>

                {!party ? <p className="muted">Ta fuzja nie dotyczy aktywnego konta demo.</p> : null}

                {party && (a.status === 'PROPOSED' || a.status === 'PARTIALLY_ACCEPTED') && myDecision === 'PENDING' ? (
                  <div className="actions">
                    <Button
                      disabled={busy}
                      onClick={() =>
                        void run('Akceptacja', () => api.decide(userId, a.id, 'accept', a.version), (x) =>
                          x.status === 'CONFIRMED' ? 'Obie strony się zgodziły. Fuzja potwierdzona, czas i potrzeba zarezerwowane.' : 'Twoja zgoda zapisana. Czekamy na drugą stronę.',
                        )
                      }
                    >
                      Akceptuję
                    </Button>
                    <Button variant="secondary" disabled={busy} onClick={() => void run('Odmowa', () => api.decide(userId, a.id, 'decline', a.version), () => 'Odmowa zapisana. Bez konsekwencji.')}>
                      Nie tym razem
                    </Button>
                  </div>
                ) : null}

                {party && a.status === 'CONFIRMED' ? (
                  <div className="actions">
                    {!iConfirmed ? (
                      <Button
                        disabled={busy}
                        onClick={() =>
                          void run('Potwierdzenie', () => api.complete(userId, a.id), (x) =>
                            x.status === 'COMPLETED' ? 'Obie strony potwierdziły wykonanie.' : 'Zapisane. Czekamy na potwierdzenie drugiej strony.',
                          )
                        }
                      >
                        Potwierdzam wykonanie
                      </Button>
                    ) : (
                      <p className="muted">Potwierdzone przez Ciebie. Czekamy na drugą stronę.</p>
                    )}
                    <Button variant="secondary" disabled={busy} onClick={() => void run('Anulowanie', () => api.decide(userId, a.id, 'cancel', a.version), () => 'Fuzja anulowana. Potrzeba wraca do puli.')}>
                      Anuluj fuzję
                    </Button>
                  </div>
                ) : null}

                {party && a.status === 'COMPLETED' ? (
                  <ButtonLink to="/kolejna" variant="secondary">
                    Przejdź do kolejnej fuzji
                  </ButtonLink>
                ) : null}
                <p className="muted">Odmowa i anulowanie nie mają konsekwencji. Nie ma długu przysługi.</p>
              </Card>
            </aside>
          </div>
        </>
      ) : null}
    </div>
  )
}
