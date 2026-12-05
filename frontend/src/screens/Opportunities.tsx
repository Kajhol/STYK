import { useApi } from '../api/ApiContext.tsx'
import { useAsync } from '../api/useAsync.ts'
import { usePageTitle } from '../app/usePageTitle.ts'
import { OpportunityCard } from '../components/domain/OpportunityCard.tsx'
import { ButtonLink, EmptyState, ErrorState, LoadingState } from '../components/ui/index.ts'
import './screens.css'

export function Opportunities() {
  usePageTitle('Możliwości')
  const api = useApi()
  const opps = useAsync(() => api.listOpportunities(), 'opps')
  const active = opps.status === 'success' ? opps.data.filter((o) => o.status === 'PROPOSED' || o.status === 'ACCEPTED') : []

  return (
    <div className="page">
      <header className="page-head">
        <h1>Możliwości</h1>
        <p className="page-head__lead">Propozycje zgodne z Twoimi granicami. Każda wymaga zgody wszystkich osób.</p>
      </header>

      <section aria-label="Lista propozycji" aria-live="polite" aria-busy={opps.status === 'loading'}>
        {opps.status === 'loading' ? <LoadingState label="Wczytuję propozycje…" /> : null}
        {opps.status === 'error' ? <ErrorState onRetry={opps.reload}>{opps.error.message}</ErrorState> : null}
        {opps.status === 'success' && active.length === 0 ? (
          <EmptyState title="Na razie brak propozycji" action={<ButtonLink to="/">Dodaj plan na dziś</ButtonLink>}>
            Dodaj plan, potrzebę albo coś do podzielenia się, a silnik poszuka dopasowań.
          </EmptyState>
        ) : null}
        {active.length > 0 ? (
          <ul role="list" className="list list--cols">
            {active.map((o) => (
              <li key={o.id}>
                <OpportunityCard opportunity={o} />
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  )
}
