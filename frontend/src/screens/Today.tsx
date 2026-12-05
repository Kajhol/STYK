import { useApi } from '../api/ApiContext.tsx'
import { useAsync } from '../api/useAsync.ts'
import { usePageTitle } from '../app/usePageTitle.ts'
import { SocialBattery } from '../components/domain/SocialBattery.tsx'
import { ButtonLink, CardLink, ErrorState, Icon, LoadingState, Notice, type IconName } from '../components/ui/index.ts'
import './screens.css'

const ENTRIES: { kind: string; title: string; hint: string; icon: IconName; tone: 'green' | 'blue' | 'amber' }[] = [
  { kind: 'plan', title: 'Co robisz?', hint: 'np. „Będę w bibliotece 9–10, uczę się C++”', icon: 'plan', tone: 'green' },
  { kind: 'potrzeba', title: 'Czego potrzebujesz?', hint: 'np. „Potrzebuję ładowarki USB-C na 2 godziny”', icon: 'need', tone: 'blue' },
  { kind: 'oferta', title: 'Czym możesz się podzielić?', hint: 'np. „Mam zapasową ładowarkę do pożyczenia”', icon: 'offer', tone: 'amber' },
]

export function Today() {
  usePageTitle('Dzisiaj')
  const api = useApi()
  const me = useAsync(() => api.getMe(), 'me')
  const opps = useAsync(() => api.listOpportunities(), 'opps')
  const waiting =
    opps.status === 'success'
      ? opps.data.filter((o) => o.status === 'PROPOSED' && o.roles.some((r) => r.isMe && r.consent === 'PENDING'))
      : []

  return (
    <div className="page">
      <header className="page-head">
        <h1>{me.status === 'success' ? `Cześć, ${me.data.user.displayName}` : 'Dzisiaj'}</h1>
        <p className="page-head__lead">Wystarczy jedna odpowiedź. Resztę dopasujemy do Twoich granic.</p>
      </header>

      <nav aria-label="Dodaj na dziś" className="entries">
        {ENTRIES.map((e) => (
          <CardLink key={e.kind} to={`/dodaj/${e.kind}`} tone={e.tone} className="entry">
            <span className="entry__icon">
              <Icon name={e.icon} />
            </span>
            <span className="entry__title">{e.title}</span>
            <span className="entry__hint">{e.hint}</span>
          </CardLink>
        ))}
      </nav>

      {waiting.length > 0 ? (
        <Notice
          tone="warning"
          title={waiting.length === 1 ? '1 propozycja czeka na Twoją decyzję' : `${waiting.length} propozycje czekają na Twoją decyzję`}
          action={
            <ButtonLink to={`/mozliwosci/${waiting[0].id}`} variant="secondary">
              Zobacz: {waiting[0].title}
            </ButtonLink>
          }
        />
      ) : null}

      {me.status === 'loading' ? <LoadingState label="Wczytuję Twoje granice…" lines={2} /> : null}
      {me.status === 'error' ? <ErrorState onRetry={me.reload}>{me.error.message}</ErrorState> : null}
      {me.status === 'success' ? <SocialBattery preferences={me.data.preferences} /> : null}
    </div>
  )
}
