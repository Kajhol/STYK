import { useApi } from '../api/ApiContext.tsx'
import { MODE_HINT, MODE_LABEL, time } from '../api/format.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { AssignmentCard } from '../components/domain/AssignmentCard.tsx'
import { ButtonLink, CardLink, EmptyState, ErrorState, Icon, LoadingState, Tag } from '../components/ui/index.ts'
import './screens.css'

/** Start (§8): „Twój dzień”. Presety to główne wejście, potrzeba obok, niżej to, co aktywne. */
export function Start() {
  usePageTitle('Twój dzień')
  const api = useApi()
  const { userId } = useSession()
  const presets = useAsync(() => api.listPresets(), 'presets')
  const home = useAsync(() => api.getHome(userId), `home-${userId}`)

  return (
    <div className="page">
      <header className="page-head">
        <h1>Twój dzień</h1>
        <p className="page-head__lead">
          To, co dla Ciebie jest codziennością, dla kogoś może być rozwiązaniem problemu. Nie musisz niczego oferować w zamian.
        </p>
      </header>

      <section className="section" aria-labelledby="presets-title">
        <h2 id="presets-title">Co i tak dziś robisz?</h2>
        {presets.status === 'loading' ? <LoadingState lines={2} label="Wczytuję gotowe czynności…" /> : null}
        {presets.status === 'error' ? <ErrorState onRetry={presets.reload}>{presets.error.message}</ErrorState> : null}
        {presets.status === 'success' ? (
          <ul role="list" className="presets">
            {presets.data.map((p) => (
              <li key={p.id}>
                <CardLink to={`/plan/nowy?preset=${p.id}`} tone={p.mode === 'ALONG' ? 'green' : 'blue'} className="preset">
                  <Icon name={p.mode === 'ALONG' ? 'route' : 'match'} />
                  <span className="preset__label">{p.label}</span>
                  <span className="preset__mode">{MODE_HINT[p.mode]}</span>
                </CardLink>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="cluster">
          <ButtonLink to="/plan/nowy" variant="secondary">
            Opisz inny plan
          </ButtonLink>
        </div>
      </section>

      <section className="section" aria-labelledby="need-title">
        <h2 id="need-title" className="visually-hidden">
          Potrzeba
        </h2>
        <CardLink to="/potrzeba/nowa" tone="amber" className="need-cta">
          <span className="entry__icon">
            <Icon name="need" />
          </span>
          <span>
            <span className="entry__title">Czego potrzebujesz?</span>
            <span className="entry__hint">Opisz rezultat. Potrzeba poczeka, aż pojawi się pasujący plan.</span>
          </span>
        </CardLink>
      </section>

      <section className="section" aria-labelledby="active-title" aria-busy={home.status === 'loading'}>
        <h2 id="active-title">Twoje plany i potrzeby</h2>
        {home.status === 'loading' ? <LoadingState label="Wczytuję Twoje plany i potrzeby…" /> : null}
        {home.status === 'error' ? <ErrorState onRetry={home.reload}>{home.error.message}</ErrorState> : null}
        {home.status === 'success' ? (
          home.data.myPlans.length + home.data.myNeeds.length + home.data.assignmentsToDecide.length === 0 ? (
            <EmptyState title="Nic aktywnego">Wybierz czynność powyżej albo dodaj potrzebę. Dopasowania pojawią się w Radarze.</EmptyState>
          ) : (
            <div className="list list--cols">
              {home.data.assignmentsToDecide.map((a) => (
                <AssignmentCard key={a.id} assignment={a} userId={userId} />
              ))}
              {home.data.myPlans.map((p) => (
                <CardLink key={p.id} to={`/radar/plan/${p.id}`} className="mini">
                  <Tag tone="green">Twój plan · {MODE_LABEL[p.mode]}</Tag>
                  <span className="mini__title">{p.title}</span>
                  <span className="muted">
                    Start {time(p.startAt)} · dołączanie do {time(p.acceptUntil)} · limit +{p.extraBudgetMinutes} min
                  </span>
                </CardLink>
              ))}
              {home.data.myNeeds.map((n) => (
                <CardLink key={n.id} to={`/radar/potrzeba/${n.id}`} className="mini">
                  <Tag tone={n.status === 'RESERVED' ? 'green' : 'blue'}>
                    {n.status === 'RESERVED' ? 'Potrzeba zarezerwowana' : 'Twoja potrzeba czeka'}
                  </Tag>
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
