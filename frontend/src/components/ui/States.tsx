import type { ReactNode } from 'react'
import { Button } from './Button.tsx'
import './States.css'

/** Stan pusty: co tu będzie i co zrobić dalej. */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="state state--empty">
      <Circles />
      <h2 className="state__title">{title}</h2>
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

/** Znak STYK: dwa przystanki na jednej linii (Po drodze i Razem). Dekoracja. */
export function Circles({ size = 72 }: { size?: number }) {
  return (
    <svg className="circles" width={size} height={size * 0.4} viewBox="0 0 40 16" aria-hidden="true">
      <line x1="6" y1="8" x2="34" y2="8" stroke="var(--ink)" strokeWidth="3" />
      <circle cx="6" cy="8" r="5" fill="var(--along)" stroke="var(--ink)" strokeWidth="2.5" />
      <circle cx="34" cy="8" r="5" fill="var(--together)" stroke="var(--ink)" strokeWidth="2.5" />
    </svg>
  )
}
