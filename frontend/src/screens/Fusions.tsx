import { useState } from 'react'
import { useLocation } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { needsCount } from '../api/format.ts'
import type { Assignment, AssignmentStatus } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { AssignmentCard } from '../components/domain/AssignmentCard.tsx'
import { EmptyState, ErrorState, LoadingState, Notice, Tabs } from '../components/ui/index.ts'
import './screens.css'

const GROUPS: { id: string; label: string; statuses: AssignmentStatus[]; empty: string }[] = [
  { id: 'pending', label: 'Do decyzji', statuses: ['PROPOSED', 'PARTIALLY_ACCEPTED'], empty: 'Nic nie czeka na zgodę.' },
  { id: 'confirmed', label: 'Potwierdzone', statuses: ['CONFIRMED'], empty: 'Brak potwierdzonych fuzji.' },
  { id: 'done', label: 'Wykonane', statuses: ['COMPLETED'], empty: 'Jeszcze nic nie zostało wykonane.' },
  { id: 'closed', label: 'Zamknięte', statuses: ['DECLINED', 'CANCELLED', 'EXPIRED'], empty: 'Brak odrzuconych ani anulowanych.' },
]

function List({ items, empty, userId }: { items: Assignment[]; empty: string; userId: string }) {
  if (!items.length) return <EmptyState title={empty} compact />
  return (
    <ul role="list" className="atile-grid atile-grid--3">
      {items.map((a) => (
        <li key={a.id}>
          <AssignmentCard assignment={a} userId={userId} />
        </li>
      ))}
    </ul>
  )
}

export function Fusions() {
  usePageTitle('Fuzje')
  const api = useApi()
  const { userId } = useSession()
  const proposed = (useLocation().state as { proposed?: number } | null)?.proposed
  const res = useAsync(() => api.listAssignments(userId), `asg-${userId}`)
  const [tab, setTab] = useState<string>()
  return (
    <div className="page page--fusions">
      <header className="page-head">
        <h1>Fuzje</h1>
        <p className="page-head__lead">Propozycje, zgody i to, co już się wydarzyło. Każda potrzeba ma osobną zgodę.</p>
      </header>
      {proposed ? (
        <Notice tone="success" title="Propozycja wysłana">
          {needsCount(proposed)} czeka na zgodę osób potrzebujących. Przełącz konto demo, żeby odpowiedzieć za nie.
        </Notice>
      ) : null}
      {res.status === 'loading' ? <LoadingState /> : null}
      {res.status === 'error' ? <ErrorState onRetry={res.reload}>{res.error.message}</ErrorState> : null}
      {res.status === 'success' ? (
        <Tabs
          label="Status fuzji"
          // Domyślnie pierwsza niepusta zakładka, żeby nie otwierać pustej listy.
          selected={tab ?? GROUPS.find((g) => res.data.some((a) => g.statuses.includes(a.status)))?.id ?? 'pending'}
          onSelect={setTab}
          items={GROUPS.map((g) => {
            const items = res.data.filter((a) => g.statuses.includes(a.status))
            return { id: g.id, label: g.label, count: items.length, panel: <List items={items} empty={g.empty} userId={userId} /> }
          })}
        />
      ) : null}
    </div>
  )
}
