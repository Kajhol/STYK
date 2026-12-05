import { LogoMark } from './Logo.tsx'
import type { ReactNode } from 'react'
import { Button } from './Button.tsx'
import './States.css'

/** Stan pusty: obraz (para kafli czynności albo znak STYK), co tu będzie i jedna akcja. */
export function EmptyState({
  title,
  children,
  action,
  art,
  level = 2,
  compact = false,
}: {
  title: string
  children?: ReactNode
  action?: ReactNode
  /** Dekoracja zamiast znaku STYK, np. para kafli czynności. */
  art?: ReactNode
  /** Poziom nagłówka: 3, gdy stan siedzi w sekcji z własnym h2. */
  level?: 2 | 3
  /** Krótki stan wewnątrz listy (np. zakładki): bez obrazu. */
  compact?: boolean
}) {
  const Heading = level === 3 ? 'h3' : 'h2'
  return (
    <div className={`state state--empty${compact ? ' state--compact' : ''}`}>
      {compact ? null : <div className="state__art">{art ?? <Circles />}</div>}
      <Heading className="state__title">{title}</Heading>
      {children ? <div className="state__text muted">{children}</div> : null}
      {action ? <div className="state__action">{action}</div> : null}
    </div>
  )
}

/** Stan błędu: co się stało i jak spróbować ponownie. Ogłaszany przez role="alert". */
export function ErrorState({
  title = 'Nie udało się wczytać danych',
  children,
  onRetry,
}: {
  title?: string
  children?: ReactNode
  onRetry?: () => void
}) {
  return (
    <div className="state state--error" role="alert">
      <h2 className="state__title">{title}</h2>
      {children ? <div className="state__text">{children}</div> : null}
      {onRetry ? (
        <div className="state__action">
          <Button variant="secondary" onClick={onRetry}>
            Spróbuj ponownie
          </Button>
        </div>
      ) : null}
    </div>
  )
}

/** Stan ładowania: tekst dla czytnika + szkielet treści (bez migotania przy reduced motion). */
export function LoadingState({ label = 'Wczytuję…', lines = 3 }: { label?: string; lines?: number }) {
  return (
    <div className="state state--loading" role="status" aria-live="polite">
      <span className="visually-hidden">{label}</span>
      <div className="skeleton" aria-hidden="true">
        {Array.from({ length: lines }, (_, i) => (
          <span key={i} className="skeleton__line" style={{ width: `${90 - i * 18}%` }} />
        ))}
      </div>
    </div>
  )
}

/** Znak STYK w stanach pustych: ten sam co w pasku, większy. Dekoracja. */
export function Circles({ size = 72 }: { size?: number }) {
  return <LogoMark size={size} className="circles" />
}
