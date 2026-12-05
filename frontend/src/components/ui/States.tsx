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

/** Motyw przenikających się okręgów (§7). Dekoracja. */
export function Circles({ size = 72 }: { size?: number }) {
  return (
    <svg className="circles" width={size} height={size * 0.62} viewBox="0 0 116 72" aria-hidden="true">
      <circle cx="36" cy="36" r="34" fill="var(--c-soft-green)" />
      <circle cx="80" cy="36" r="34" fill="var(--c-soft-blue)" style={{ mixBlendMode: 'multiply' }} />
    </svg>
  )
}
