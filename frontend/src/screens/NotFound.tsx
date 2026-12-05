import { usePageTitle } from '../app/usePageTitle.ts'
import { ButtonLink, EmptyState } from '../components/ui/index.ts'

export function NotFound() {
  usePageTitle('Nie ma takiej strony')
  return (
    <div className="page">
      <h1>Nie ma takiej strony</h1>
      <EmptyState title="Ten adres nigdzie nie prowadzi" action={<ButtonLink to="/">Wróć do ekranu Dzisiaj</ButtonLink>} />
    </div>
  )
}
