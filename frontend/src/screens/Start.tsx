import { Link } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { MODE_HINT, time } from '../api/format.ts'
import type { Plan } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { AssignmentCard } from '../components/domain/AssignmentCard.tsx'
import { CardLink, ErrorState, Icon, LoadingState } from '../components/ui/index.ts'
import './screens.css'

// Data liczona raz przy wczytaniu modułu (render musi być czysty).
const TODAY = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())

/** Wiersz rozkładu dla planu: godzina, mini-linia przystanków, tytuł, limit. */
function PlanRow({ plan }: { plan: Plan }) {
  return (
    <CardLink to={`/radar/plan/${plan.id}`} className={`trip trip--${plan.mode.toLowerCase()}`}>
      <time className="trip__time" dateTime={plan.startAt}>
        {time(plan.startAt)}
      </time>
      <span className="trip__body">
        <span className="trip__title">{plan.title}</span>
        <span className={`mini-line ${plan.places.length < 2 ? 'mini-line--single' : ''}`} aria-hidden="true">
          {plan.places.map((p) => (
            <span key={p.id} className="mini-line__stop" />
          ))}
        </span>
        <span className="trip__meta">{plan.places.map((p) => p.label).join(', potem ')}</span>
        <span className="cluster">
          <span className="delta delta--sm">do +{plan.extraBudgetMinutes} min</span>
          <span className="muted">Dołączanie do {time(plan.acceptUntil)}</span>
        </span>
      </span>
    </CardLink>
  )
}

export function Start() {
  usePageTitle('Twój dzień')
  const api = useApi()
  const { userId } = useSession()
  const presets = useAsync(() => api.listPresets(), 'presets')
  const home = useAsync(() => api.getHome(userId), `home-${userId}`)
  const hasAny =
    home.status === 'success' && home.data.myPlans.length + home.data.myNeeds.length + home.data.assignmentsToDecide.length > 0

  return (
    <div className="page">
      <header className="page-head">
        <h1>Twój dzień</h1>
        <p className="page-head__date">{TODAY}</p>
      </header>

      {home.status === 'loading' ? <LoadingState label="Wczytuję Twój rozkład…" /> : null}
      {home.status === 'error' ? <ErrorState onRetry={home.reload}>{home.error.message}</ErrorState> : null}
      {hasAny && home.status === 'success' ? (
        <section className="section" aria-labelledby="timetable-title">
          <h2 id="timetable-title">Rozkład</h2>
          <ul role="list" className="timetable">
            {home.data.assignmentsToDecide.map((a) => (
              <li key={a.id}>
                <AssignmentCard assignment={a} userId={userId} />
              </li>
            ))}
            {home.data.myPlans.map((p) => (
              <li key={p.id}>
                <PlanRow plan={p} />
              </li>
            ))}
            {home.data.myNeeds.map((n) => (
              <li key={n.id}>
                <CardLink to={`/radar/potrzeba/${n.id}`} className="trip trip--need">
                  <span className="trip__time">
                    <span className="trip__pre">do</span>
                    <time dateTime={n.deadlineAt}>{time(n.deadlineAt)}</time>
                  </span>
                  <span className="trip__body">
                    <span className="trip__title">{n.title}</span>
                    <span className="trip__meta">
                      {n.status === 'RESERVED' ? 'Zarezerwowana. Szczegóły w zakładce Fuzje.' : 'Twoja potrzeba czeka na pasujący plan.'}
                    </span>
                  </span>
                </CardLink>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="section" aria-labelledby="presets-title">
        <h2 id="presets-title">Co i tak dziś robisz?</h2>
        {presets.status === 'loading' ? <LoadingState lines={2} label="Wczytuję gotowe czynności…" /> : null}
        {presets.status === 'error' ? <ErrorState onRetry={presets.reload}>{presets.error.message}</ErrorState> : null}
        {presets.status === 'success' ? (
          <ul role="list" className="presets">
            {presets.data.map((p) => (
              <li key={p.id}>
                <Link to={`/plan/nowy?preset=${p.id}`} className={`preset preset--${p.mode.toLowerCase()}`}>
                  <span className="preset__label">{p.label}</span>
                  <span className="preset__mode">{MODE_HINT[p.mode]}</span>
                </Link>
              </li>
            ))}
            <li>
              <Link to="/plan/nowy" className="preset preset--other">
                <span className="preset__label">Coś innego</span>
                <span className="preset__mode">Opisz inny plan</span>
              </Link>
            </li>
          </ul>
        ) : null}
      </section>

      <section className="section" aria-labelledby="need-title">
        <h2 id="need-title">Czego potrzebujesz?</h2>
        <Link to="/potrzeba/nowa" className="need-cta">
          <span className="need-cta__field">Np. naprawić spodnie, odebrać wydruk, pożyczyć ładowarkę</span>
          <span className="need-cta__btn">
            Dodaj potrzebę <Icon name="arrow" size={18} />
          </span>
        </Link>
        <p className="muted">Nie musisz niczego oferować w zamian. Potrzeba poczeka, aż pojawi się pasujący plan.</p>
      </section>
    </div>
  )
}
