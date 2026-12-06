import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import {
  API_ERROR_TITLE,
  DECISION_ICON,
  DECISION_LABEL,
  MODE_LABEL,
  MODE_PATH,
  MODE_TONE,
  STATUS_LABEL,
  STATUS_TONE,
  minutes,
  money,
  range,
} from '../api/format.ts'
import { ApiError } from '../api/services.ts'
import type { Assignment, Place } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { CampusMap, MapLegend } from '../components/domain/CampusMap.tsx'
import { PresetThumb } from '../components/domain/PresetThumb.tsx'
import { StatusIcon } from '../components/domain/StatusIcon.tsx'
import { TimelineView } from '../components/domain/TimelineView.tsx'
import { TtlCountdown } from '../components/domain/TtlCountdown.tsx'
import { Button, ButtonLink, Card, CheckboxField, ErrorState, Icon, LoadingState, Notice, Tag } from '../components/ui/index.ts'
import { PersonAvatar, PersonName } from '../components/domain/Polsl.tsx'
import './screens.css'

type Feedback = {
  tone: 'success' | 'info' | 'error'
  title?: string
  text: string
  refreshable?: boolean
}

/** Gdzie to się dzieje: trasa gospodarza i punkty tej potrzeby (żółty), albo miejsce wspólnej czynności. */
function FusionMap({ a, places }: { a: Assignment; places: Place[] }) {
  const points = [a.need.servicePlace, a.need.handoverPlace].filter((p): p is Place => Boolean(p))
  const along = a.plan.mode === 'ALONG'
  return (
    <div>
      <CampusMap
        places={places}
        lines={along ? [{ mode: 'ALONG', stops: a.plan.places }] : []}
        markers={[
          ...a.plan.places.map((p) => ({ place: p, kind: along ? ('stop' as const) : ('together' as const) })),
          ...points.map((p) => ({ place: p, kind: 'extra' as const })),
        ]}
        summary={`Schemat: ${along ? `trasa ${a.plan.places.map((p) => p.label).join(', potem ')}` : `miejsce ${a.plan.places[0]?.label}`}${points.length ? `, punkty tej potrzeby: ${points.map((p) => p.label).join(', ')}` : ''}.`}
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

/** Prywatna zgoda na kolejny kontakt bezpośrednio na karcie zakończonej fuzji (§5, T12). */
function CompletedFollowUp({ assignmentId, otherName }: { assignmentId: string; otherName: string }) {
  const api = useApi()
  const { userId } = useSession()
  const [tick, setTick] = useState(0)
  const consents = useAsync(() => api.listFollowUpConsents(userId), `fd-fc-${userId}-${assignmentId}-${tick}`)
  const suggestions = useAsync(() => api.listFollowUps(userId), `fd-fu-${userId}-${assignmentId}-${tick}`)
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState<{ tone: 'info' | 'error'; text: string }>()

  const current = consents.status === 'success' ? consents.data.find((c) => c.assignment.id === assignmentId) : undefined
  const match = suggestions.status === 'success' ? suggestions.data.find((s) => s.fromAssignmentId === assignmentId) : undefined

  async function onToggle() {
    if (!current) return
    const nextValue = !current.myOptIn
    setSaving(true)
    setNote(undefined)
    try {
      await api.setFollowUp(userId, assignmentId, nextValue)
      setNote({
        tone: 'info',
        text: nextValue
          ? 'Zapisano prywatną zgodę. Druga osoba nie zobaczy tego wyboru.'
          : 'Zgoda została wycofana.',
      })
      setTick((t) => t + 1)
    } catch (err) {
      setNote({ tone: 'error', text: (err as Error).message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="stack">
      {current ? (
        <CheckboxField
          label={`Chętnie spotkam się ponownie z: ${otherName}`}
          hint="Wybór prywatny: druga strona zobaczy okazję tylko przy wzajemnej zgodzie i pasującym planie."
          checked={current.myOptIn}
          disabled={saving}
          onChange={() => void onToggle()}
        />
      ) : null}
      {note ? <Notice tone={note.tone}>{note.text}</Notice> : null}
      {match ? (
        <Notice tone="success" title={match.rolesSwapped ? 'Nowa okazja: Role Switch' : 'Nowa okazja do kolejnej fuzji'}>
          {match.explanation}
        </Notice>
      ) : null}
      <ButtonLink to="/powtorka" variant="secondary" className="btn--glass-pill">
        Przejdź do powtórki
      </ButtonLink>
    </div>
  )
}

export function FusionDetail() {
  const { id = '' } = useParams()
  const api = useApi()
  const { userId, setUserId } = useSession()
  const res = useAsync(() => api.getAssignment(id, userId), `${id}|${userId}`)
  const [override, setOverride] = useState<{ forId: string; data: Assignment }>()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Feedback>()
  const a = override?.forId === id ? override.data : res.status === 'success' ? res.data : undefined
  const places = useAsync(() => api.listPlaces(), 'places')
  usePageTitle(a ? a.need.title : 'Fuzja')

  const host = a?.plan.hostId === userId
  const party = Boolean(a && (host || a.need.requesterId === userId))
  const myDecision = a ? (host ? a.hostDecision : a.requesterDecision) : 'PENDING'
  const iConfirmed = a ? Boolean(host ? a.hostConfirmedAt : a.requesterConfirmedAt) : false
  const isPendingStatus = a?.status === 'PROPOSED' || a?.status === 'PARTIALLY_ACCEPTED'

  async function run(label: string, fn: () => Promise<Assignment>, ok: (x: Assignment) => string) {
    setBusy(true)
    setMsg(undefined)
    try {
      const next = await fn()
      setOverride({ forId: id, data: next })
      setMsg({ tone: 'success', text: ok(next) })
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null
      const title = (apiErr?.code && API_ERROR_TITLE[apiErr.code]) || label
      setMsg({
        tone: 'error',
        title,
        text: (err as Error).message,
        refreshable: apiErr?.status === 409,
      })
    } finally {
      setBusy(false)
    }
  }

  function refresh() {
    setOverride(undefined)
    setMsg(undefined)
    res.reload()
  }

  return (
    <div className="page">
      <Link to={a ? MODE_PATH[a.plan.mode] : '/fuzje'} className="back-link">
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
          <header className="page-head">
            <h1>Fuzja</h1>
          </header>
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
            {isPendingStatus ? <TtlCountdown acceptUntil={a.plan.acceptUntil} /> : null}
          </header>

          <div className="detail detail--sheet detail--decide">
            <Card className="stack sheet-card">
              <h2>Kto, co, gdzie, kiedy</h2>
              {places.status === 'success' ? <FusionMap a={a} places={places.data} /> : null}
              {a.plan.mode === 'TOGETHER' ? (
                <TimelineView
                  schedule={[
                    {
                      kind: 'BASE',
                      startAt: a.plan.startAt,
                      endAt: a.plan.baseEndAt,
                      place: a.plan.places[0],
                      label: `${a.plan.hostName}: ${a.plan.title}`,
                    },
                    {
                      kind: 'EXTRA',
                      startAt: a.proposedStartAt,
                      endAt: a.proposedEndAt,
                      place: a.need.servicePlace ?? a.plan.places[0],
                      label: `${a.need.requesterName}: ${a.need.title}`,
                      needId: a.need.id,
                    },
                  ]}
                  windowEnd={new Date(new Date(a.plan.baseEndAt).getTime() + a.plan.extraBudgetMinutes * 60_000).toISOString()}
                />
              ) : null}
              <dl className="facts">
                <div>
                  <dt>Gospodarz</dt>
                  <dd className="person">
                    <PersonAvatar name={a.plan.hostName} />
                    <span>
                      <PersonName name={a.plan.hostName} affiliation={a.plan.hostAffiliation} />
                      {host ? ' (Ty)' : ''}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>Potrzebuje</dt>
                  <dd className="person">
                    <PersonAvatar name={a.need.requesterName} />
                    <span>
                      <PersonName name={a.need.requesterName} affiliation={a.need.requesterAffiliation} />
                      {!host && party ? ' (Ty)' : ''}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>Kiedy</dt>
                  <dd>{range(a.proposedStartAt, a.proposedEndAt)}</dd>
                </div>
                <div>
                  <dt>Gdzie</dt>
                  <dd>
                    {a.need.servicePlace?.label ?? a.plan.places[0]?.label}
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
              <Card className="stack sheet-card">
                <h2>Zgody</h2>
                <ul role="list" className="decisions">
                  <li className="decisions__item" data-decision={a.hostDecision}>
                    <Icon name={DECISION_ICON[a.hostDecision]} size={16} />
                    <span>
                      <PersonName strong name={a.plan.hostName} affiliation={a.plan.hostAffiliation} />: {DECISION_LABEL[a.hostDecision]}
                    </span>
                  </li>
                  <li className="decisions__item" data-decision={a.requesterDecision}>
                    <Icon name={DECISION_ICON[a.requesterDecision]} size={16} />
                    <span>
                      <PersonName strong name={a.need.requesterName} affiliation={a.need.requesterAffiliation} />: {DECISION_LABEL[a.requesterDecision]}
                    </span>
                  </li>
                </ul>

                {isPendingStatus ? (
                  <Notice tone="info" title="Bez rezerwacji do czasu obu zgód">
                    Jednostronna zgoda niczego nie rezerwuje. Czas i potrzeba zostaną zarezerwowane dopiero po zgodzie obu stron.
                  </Notice>
                ) : null}

                {a.status === 'CONFIRMED' || a.status === 'COMPLETED' ? (
                  <div className="stack">
                    <h3>Potwierdzenie wykonania</h3>
                    <ul role="list" className="decisions">
                      <li className="decisions__item">
                        <Icon name={a.hostConfirmedAt ? 'check' : 'hourglass'} size={16} />
                        <span>
                          <strong>{a.plan.hostName}</strong>: {a.hostConfirmedAt ? 'potwierdzono wykonanie' : 'czeka na potwierdzenie'}
                        </span>
                      </li>
                      <li className="decisions__item">
                        <Icon name={a.requesterConfirmedAt ? 'check' : 'hourglass'} size={16} />
                        <span>
                          <strong>{a.need.requesterName}</strong>:{' '}
                          {a.requesterConfirmedAt ? 'potwierdzono wykonanie' : 'czeka na potwierdzenie'}
                        </span>
                      </li>
                    </ul>
                  </div>
                ) : null}

                <div aria-live="polite">
                  {msg ? (
                    <Notice
                      tone={msg.tone}
                      title={msg.title}
                      action={
                        msg.refreshable ? (
                          <Button variant="secondary" onClick={refresh}>
                            Odśwież stan
                          </Button>
                        ) : undefined
                      }
                    >
                      {msg.text}
                    </Notice>
                  ) : null}
                </div>

                {!party ? (
                  <div className="stack">
                    <p className="muted">Ta fuzja nie dotyczy aktywnego konta demo.</p>
                    <div className="actions">
                      <Button variant="secondary" className="btn--glass-pill" onClick={() => setUserId(a.plan.hostId)}>
                        Przełącz na: {a.plan.hostName}
                      </Button>
                      <Button variant="secondary" className="btn--glass-pill" onClick={() => setUserId(a.need.requesterId)}>
                        Przełącz na: {a.need.requesterName}
                      </Button>
                    </div>
                  </div>
                ) : null}

                {party && isPendingStatus && myDecision === 'PENDING' ? (
                  <div className="actions">
                    <Button
                      disabled={busy}
                      onClick={() =>
                        void run('Akceptacja', () => api.decide(userId, a.id, 'accept', a.version), (x) =>
                          x.status === 'CONFIRMED'
                            ? 'Obie strony się zgodziły. Fuzja potwierdzona, czas i potrzeba zarezerwowane.'
                            : 'Twoja zgoda zapisana. Czekamy na drugą stronę.',
                        )
                      }
                    >
                      Akceptuję
                    </Button>
                    <Button
                      variant="ghost"
                      className="btn--danger-soft"
                      disabled={busy}
                      onClick={() =>
                        void run('Odmowa', () => api.decide(userId, a.id, 'decline', a.version), () => 'Odmowa zapisana. Bez konsekwencji.')
                      }
                    >
                      Nie tym razem
                    </Button>
                  </div>
                ) : null}

                {party && isPendingStatus && myDecision === 'ACCEPTED' ? (
                  <div className="stack">
                    <p className="muted">
                      Twoja zgoda jest zapisana. Czekamy na odpowiedź: <strong>{host ? a.need.requesterName : a.plan.hostName}</strong>.
                    </p>
                    <div className="actions">
                      <Button
                        variant="ghost"
                        className="btn--danger-soft"
                        disabled={busy}
                        onClick={() =>
                          void run(
                            'Anulowanie',
                            () => api.decide(userId, a.id, 'cancel', a.version),
                            () => 'Propozycja anulowana. Potrzeba wraca do puli.',
                          )
                        }
                      >
                        Anuluj propozycję
                      </Button>
                    </div>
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
                    <Button
                      variant="ghost"
                      className="btn--danger-soft"
                      disabled={busy}
                      onClick={() =>
                        void run('Anulowanie', () => api.decide(userId, a.id, 'cancel', a.version), () => 'Fuzja anulowana. Potrzeba wraca do puli.')
                      }
                    >
                      Anuluj fuzję
                    </Button>
                  </div>
                ) : null}

                {party && a.status === 'COMPLETED' ? (
                  <CompletedFollowUp assignmentId={a.id} otherName={host ? a.need.requesterName : a.plan.hostName} />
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
