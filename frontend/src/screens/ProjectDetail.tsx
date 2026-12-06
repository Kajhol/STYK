import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { dayTime } from '../api/format.ts'
import type { JoinRequest, ProjectView } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { ProjectThumb } from '../components/domain/ProjectThumb.tsx'
import { PROJECT_LABEL, peopleCount, projectStatus } from '../components/domain/projectArt.ts'
import { Button, Card, CheckboxField, ErrorState, Icon, LoadingState, Notice, Tag, TextAreaField } from '../components/ui/index.ts'
import { PersonName } from '../components/domain/Polsl.tsx'
import './screens.css'

const REQUEST_LABEL: Record<JoinRequest['status'], string> = {
  PENDING: 'Czeka na Twoją decyzję',
  ACCEPTED: 'Przyjęte',
  DECLINED: 'Nie tym razem',
  WITHDRAWN: 'Wycofane',
}

/** Autor: zgłoszenia do projektu, decyzja przy każdym osobno. */
function Requests({ v, busy, onDecide }: { v: ProjectView; busy: boolean; onDecide: (id: string, action: 'accept' | 'decline') => void }) {
  const full = v.project.members.length >= v.project.spots
  if (!v.requests.length) return <p className="muted">Na razie nikt się nie zgłosił. Projekt jest widoczny dla osób z kampusu.</p>
  return (
    <ul role="list" className="requests">
      {v.requests.map((r) => (
        <li key={r.id} className="request">
          <p className="request__who">
            <PersonName strong name={r.userName} affiliation={r.userAffiliation} /> <span className="muted">· {dayTime(r.createdAt)}</span>
          </p>
          {r.skills.length ? (
            <p className="pcard__skills">
              {r.skills.map((s) => (
                <span key={s} className="skill">
                  {s}
                </span>
              ))}
            </p>
          ) : null}
          {r.message ? <p>„{r.message}”</p> : null}
          {r.status === 'PENDING' ? (
            <div className="actions">
              <Button disabled={busy || full} onClick={() => onDecide(r.id, 'accept')}>
                Przyjmuję
              </Button>
              <Button variant="ghost" className="btn--danger-soft" disabled={busy} onClick={() => onDecide(r.id, 'decline')}>
                Nie tym razem
              </Button>
            </div>
          ) : (
            <Tag tone={r.status === 'ACCEPTED' ? 'green' : 'neutral'}>{REQUEST_LABEL[r.status]}</Tag>
          )}
        </li>
      ))}
    </ul>
  )
}

/** Osoba z zewnątrz: zgłoszenie z umiejętnościami i krótką wiadomością, potem status słowami. */
function Join({ v, busy, onJoin, onWithdraw }: { v: ProjectView; busy: boolean; onJoin: (msg: string, skills: string[]) => void; onWithdraw: (id: string) => void }) {
  const [msg, setMsg] = useState('')
  const [skills, setSkills] = useState<string[]>([])
  const r = v.myRequest
  if (r?.status === 'ACCEPTED')
    return (
      <Notice tone="success" title="Jesteś w projekcie">
        Umówcie się w publicznym punkcie: {v.project.place.label}. Nie podawaj w aplikacji haseł ani danych prywatnych.
      </Notice>
    )
  if (r?.status === 'PENDING')
    return (
      <div className="stack">
        <Notice tone="info" title="Zgłoszenie wysłane">
          {v.project.ownerName} zobaczy je i zdecyduje. Odmowa nie ma żadnych konsekwencji.
        </Notice>
        <Button variant="ghost" className="btn--danger-soft" disabled={busy} onClick={() => onWithdraw(r.id)}>
          Wycofaj zgłoszenie
        </Button>
      </div>
    )
  if (v.project.status !== 'OPEN') return <p className="muted">Autor ma już komplet osób.</p>
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        onJoin(msg, skills)
      }}
    >
      {r?.status === 'DECLINED' ? <p className="muted">Poprzednie zgłoszenie nie zostało przyjęte. Możesz zgłosić się ponownie.</p> : null}
      <fieldset className="plain-fieldset">
        <legend className="field__label">Co możesz wnieść?</legend>
        <div className="sheet-list">
          {v.project.lookingFor.map((s) => (
            <CheckboxField
              key={s}
              label={s}
              checked={skills.includes(s)}
              onChange={() => setSkills(skills.includes(s) ? skills.filter((x) => x !== s) : [...skills, s])}
            />
          ))}
        </div>
      </fieldset>
      <TextAreaField label="Kilka słów od Ciebie (opcjonalnie)" hint="Bez danych kontaktowych i haseł." value={msg} onChange={(e) => setMsg(e.target.value)} rows={3} maxLength={280} />
      <Button type="submit" disabled={busy} block>
        {busy ? 'Wysyłam…' : 'Zgłoś się do projektu'}
      </Button>
    </form>
  )
}

export function ProjectDetail() {
  const { id = '' } = useParams()
  const api = useApi()
  const { userId } = useSession()
  const created = Boolean((useLocation().state as { created?: boolean } | null)?.created)
  const [tick, setTick] = useState(0)
  const res = useAsync(() => api.getProject(userId, id), `${id}-${userId}-${tick}`)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const v = res.status === 'success' ? res.data : undefined
  usePageTitle(v ? v.project.title : 'Projekt')

  async function run(fn: () => Promise<unknown>) {
    setBusy(true)
    setError(undefined)
    try {
      await fn()
      setTick((t) => t + 1)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const owner = v?.project.ownerId === userId
  const status = v ? projectStatus(v, userId) : null

  return (
    <div className="page">
      <Link to="/projekty" className="back-link">
        <Icon name="back" size={18} /> Projekty
      </Link>
      {res.status === 'loading' && !v ? (
        <>
          <h1 className="visually-hidden">Projekt</h1>
          <LoadingState lines={5} />
        </>
      ) : null}
      {res.status === 'error' ? (
        <>
          <header className="page-head">
            <h1>Projekt</h1>
          </header>
          <ErrorState onRetry={res.reload}>{res.error.message}</ErrorState>
        </>
      ) : null}
      {v ? (
        <>
          <header className="page-head">
            <ProjectThumb category={v.project.category} />
            <div className="cluster">
              <Tag>{PROJECT_LABEL[v.project.category]}</Tag>
              {status ? <Tag tone={status.tone}>{status.label}</Tag> : null}
            </div>
            <h1>{v.project.title}</h1>
            <p className="page-head__lead">
              Autor: <PersonName name={v.project.ownerName} affiliation={v.project.ownerAffiliation} />
              {owner ? ' (Ty)' : ''}
            </p>
            <p className="muted">
              {v.project.place.label} · ok. {v.project.weeklyHours} h tygodniowo · wolne miejsca:{' '}
              {Math.max(0, v.project.spots - v.project.members.length)} z {v.project.spots}
            </p>
          </header>
          {created ? <Notice tone="success" title="Projekt dodany">Osoby z kampusu zobaczą go w zakładce Projekty.</Notice> : null}

          <div className="detail detail--sheet">
            <Card className="stack sheet-card">
              <h2>O projekcie</h2>
              <p className="prose">{v.project.description}</p>
              <div className="sheet-group">
                <h3 className="sheet-group__label">Kogo szukamy</h3>
                <p className="pcard__skills">
                  {v.project.lookingFor.map((s) => (
                    <span key={s} className="skill">
                      {s}
                    </span>
                  ))}
                </p>
              </div>
              <dl className="ios-rows">
                <div className="ios-rows__row">
                  <Icon name="user" size={18} />
                  <dt>Wolne miejsca</dt>
                  <dd>
                    {Math.max(0, v.project.spots - v.project.members.length)} z {v.project.spots}
                  </dd>
                </div>
                <div className="ios-rows__row">
                  <Icon name="clock" size={18} />
                  <dt>Czas</dt>
                  <dd>ok. {v.project.weeklyHours} h tygodniowo (szacunek autora)</dd>
                </div>
                <div className="ios-rows__row">
                  <Icon name="place" size={18} />
                  <dt>Spotkania</dt>
                  <dd>{v.project.place.label}</dd>
                </div>
                <div className="ios-rows__row">
                  <Icon name="match" size={18} />
                  <dt>W zespole</dt>
                  <dd>{v.project.members.length ? v.project.members.map((m) => m.name).join(', ') : `${v.project.ownerName}, szuka: ${peopleCount(v.project.spots)}`}</dd>
                </div>
              </dl>
            </Card>

            <aside className="stack detail__aside" aria-label={owner ? 'Zgłoszenia' : 'Dołączanie'}>
              <Card className="stack sheet-card">
                <h2>{owner ? 'Zgłoszenia' : 'Chcesz dołączyć?'}</h2>
                <div aria-live="polite">{error ? <Notice tone="error">{error}</Notice> : null}</div>
                {owner ? (
                  <Requests v={v} busy={busy} onDecide={(rid, action) => void run(() => api.decideRequest(userId, rid, action))} />
                ) : (
                  <Join
                    v={v}
                    busy={busy}
                    onJoin={(msg, skills) => void run(() => api.requestToJoin(userId, v.project.id, msg, skills))}
                    onWithdraw={(rid) => void run(() => api.withdrawRequest(userId, rid))}
                  />
                )}
                <p className="sheet-card__note">Nikt nie musi nikogo przyjmować ani się tłumaczyć. Spotkania tylko w publicznych miejscach.</p>
              </Card>
            </aside>
          </div>
        </>
      ) : null}
    </div>
  )
}
