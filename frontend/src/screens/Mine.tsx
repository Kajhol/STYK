import { useState } from 'react'
import { useApi } from '../api/ApiContext.tsx'
import type { Opportunity, OpportunityStatus } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { usePageTitle } from '../app/usePageTitle.ts'
import { OpportunityCard } from '../components/domain/OpportunityCard.tsx'
import { EmptyState, ErrorState, LoadingState, Tabs } from '../components/ui/index.ts'
import './screens.css'

const GROUPS: { id: string; label: string; statuses: OpportunityStatus[]; empty: string }[] = [
  { id: 'pending', label: 'Oczekujące', statuses: ['PROPOSED'], empty: 'Nic nie czeka na decyzję.' },
  { id: 'accepted', label: 'Przyjęte', statuses: ['ACCEPTED'], empty: 'Brak przyjętych propozycji.' },
  { id: 'cancelled', label: 'Anulowane', statuses: ['DECLINED', 'CANCELLED', 'EXPIRED'], empty: 'Brak anulowanych.' },
  { id: 'done', label: 'Zakończone', statuses: ['COMPLETED'], empty: 'Jeszcze nic nie zakończyłaś ani nie zakończyłeś.' },
]

function List({ items, empty }: { items: Opportunity[]; empty: string }) {
  if (items.length === 0) return <EmptyState title={empty} />
  return (
    <ul role="list" className="list list--cols">
      {items.map((o) => (
        <li key={o.id}>
          <OpportunityCard opportunity={o} />
        </li>
      ))}
    </ul>
  )
}

export function Mine() {
  usePageTitle('Moje aktywności')
  const api = useApi()
  const opps = useAsync(() => api.listOpportunities(), 'opps')
  const [tab, setTab] = useState('pending')

  return (
    <div className="page">
      <header className="page-head">
        <h1>Moje aktywności</h1>
        <p className="page-head__lead">Wszystko, w czym bierzesz udział albo brałaś lub brałeś.</p>
      </header>
      {opps.status === 'loading' ? <LoadingState label="Wczytuję aktywności…" /> : null}
      {opps.status === 'error' ? <ErrorState onRetry={opps.reload}>{opps.error.message}</ErrorState> : null}
      {opps.status === 'success' ? (
        <Tabs
          label="Status aktywności"
          selected={tab}
          onSelect={setTab}
          items={GROUPS.map((g) => {
            const items = opps.data.filter((o) => g.statuses.includes(o.status))
            return { id: g.id, label: g.label, count: items.length, panel: <List items={items} empty={g.empty} /> }
          })}
        />
      ) : null}
    </div>
  )
}
