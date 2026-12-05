import { useApi } from '../api/ApiContext.tsx'
import { MODE_LABEL, time } from '../api/format.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { AssignmentCard } from '../components/domain/AssignmentCard.tsx'
import { ButtonLink, CardLink, EmptyState, ErrorState, Icon, LoadingState, Tag } from '../components/ui/index.ts'
import './screens.css'

export function Start() {
  usePageTitle('Start')
  const api = useApi()
  const { userId } = useSession()
  const presets = useAsync(() => api.listPresets(), 'presets')
  const home = useAsync(() => api.getHome(userId), `home-${userId}`)

  return (
    <div className="page">
      <header className="page-head">
        <h1>Co dziś łączymy?</h1>
        <p className="page-head__lead">
          To, co dla Ciebie jest codziennością, dla kogoś może być rozwiązaniem problemu. Nie musisz niczego oferować w zamian.
        </p>
      </header>

      <nav aria-label="Dodaj" className="entries">
        <CardLink to="/plan/nowy" tone="green" className="entry">
          <span className="entry__icon">
            <Icon name="route" />
          </span>
          <span className="entry__title">Co i tak robisz?</span>
          <span className="entry__hint">Idziesz na ksero, szyjesz, gotujesz. Ktoś może dołączyć w Twoim limicie czasu.</span>
        </CardLink>
        <CardLink to="/potrzeba/nowa" tone="blue" className="entry">
          <span className="entry__icon">
            <Icon name="need" />
          </span>
          <span className="entry__title">Czego potrzebujesz?</span>
          <span className="entry__hint">Opisz rezultat. Potrzeba poczeka, aż pojawi się pasujący plan.</span>
        </CardLink>
      </nav>

      <section className="section" aria-labelledby="presets-title">
        <h2 id="presets-title">Szybki plan</h2>
        {presets.status === 'success' ? (
          <ul role="list" className="cluster">
            {presets.data.map((p) => (
              <li key={p.id}>
                <ButtonLink to={`/plan/nowy?preset=${p.id}`} variant="secondary">
                  {p.label}
                  <span className="muted preset-mode">{MODE_LABEL[p.mode]}</span>
                </ButtonLink>
              </li>
            ))}
          </ul>
        ) : (
          <LoadingState lines={1} label="Wczytuję gotowe czynności…" />
        )}
      </section>

      <section className="section" aria-labelledby="active-title" aria-busy={home.status === 'loading'}>
        <h2 id="active-title">Twoje aktywne</h2>
        {home.status === 'loading' ? <LoadingState label="Wczytuję Twoje plany i potrzeby…" /> : null}
        {home.status === 'error' ? <ErrorState onRetry={home.reload}>{home.error.message}</ErrorState> : null}
        {home.status === 'success' ? (
          home.data.myPlans.length + home.data.myNeeds.length + home.data.assignmentsToDecide.length === 0 ? (
            <EmptyState title="Nic aktywnego">Dodaj plan albo potrzebę. Dopasowania pojawią się w Radarze.</EmptyState>
          ) : (
            <div className="list list--cols">
              {home.data.assignmentsToDecide.map((a) => (
                <AssignmentCard key={a.id} assignment={a} userId={userId} />
              ))}
              {home.data.myPlans.map((p) => (
                <CardLink key={p.id} to={`/radar/plan/${p.id}`} className="mini">
                  <span className="mini__head">
                    <Tag tone="green">Twój plan · {MODE_LABEL[p.mode]}</Tag>
                  </span>
                  <span className="mini__title">{p.title}</span>
                  <span className="muted">
                    Start {time(p.startAt)} · dołączanie do {time(p.acceptUntil)} · limit +{p.extraBudgetMinutes} min
                  </span>
                </CardLink>
              ))}
              {home.data.myNeeds.map((n) => (
                <CardLink key={n.id} to={`/radar/potrzeba/${n.id}`} className="mini">
                  <span className="mini__head">
                    <Tag tone={n.status === 'RESERVED' ? 'green' : 'blue'}>
                      {n.status === 'RESERVED' ? 'Potrzeba zarezerwowana' : 'Twoja potrzeba czeka'}
                    </Tag>
                  </span>
                  <span className="mini__title">{n.title}</span>
                  <span className="muted">Do {time(n.deadlineAt)}</span>
                </CardLink>
              ))}
            </div>
          )
        ) : null}
      </section>
    </div>
  )
}
