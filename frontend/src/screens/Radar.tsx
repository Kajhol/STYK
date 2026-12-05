import { useApi } from '../api/ApiContext.tsx'
import { MODE_LABEL, MODE_TONE, time } from '../api/format.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { ButtonLink, CardLink, EmptyState, ErrorState, LoadingState, Tag } from '../components/ui/index.ts'
import './screens.css'

/** Radar: wybierz plan lub potrzebę, dla której chcesz zobaczyć dopasowania. */
export function Radar() {
  usePageTitle('Fusion Radar')
  const api = useApi()
  const { userId } = useSession()
  const home = useAsync(() => api.getHome(userId), `home-${userId}`)
  return (
    <div className="page">
      <header className="page-head">
        <h1>Fusion Radar</h1>
        <p className="page-head__lead">Dopasowania dla Twoich planów i potrzeb, z wyjaśnieniem i dodatkowym czasem.</p>
      </header>
      {home.status === 'loading' ? <LoadingState /> : null}
      {home.status === 'error' ? <ErrorState onRetry={home.reload}>{home.error.message}</ErrorState> : null}
      {home.status === 'success' ? (
        home.data.myPlans.length + home.data.myNeeds.length === 0 ? (
          <EmptyState
            title="Radar nie ma jeszcze czego szukać"
            action={
              <div className="cluster">
                <ButtonLink to="/plan/nowy">Dodaj plan</ButtonLink>
                <ButtonLink to="/potrzeba/nowa" variant="secondary">
                  Dodaj potrzebę
                </ButtonLink>
              </div>
            }
          >
            Dodaj to, co i tak robisz, albo to, czego potrzebujesz.
          </EmptyState>
        ) : (
          <ul role="list" className="list list--cols">
            {home.data.myPlans.map((p) => (
              <li key={p.id}>
                <CardLink to={`/radar/plan/${p.id}`} className="mini">
                  <Tag tone={MODE_TONE[p.mode]}>Twój plan, {MODE_LABEL[p.mode].toLowerCase()}</Tag>
                  <span className="mini__title">{p.title}</span>
                  <span className="muted">Dołączanie do {time(p.acceptUntil)}</span>
                </CardLink>
              </li>
            ))}
            {home.data.myNeeds.map((n) => (
              <li key={n.id}>
                <CardLink to={`/radar/potrzeba/${n.id}`} className="mini">
                  <Tag tone="blue">Potrzeba</Tag>
                  <span className="mini__title">{n.title}</span>
                  <span className="muted">Do {time(n.deadlineAt)}</span>
                </CardLink>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  )
}
