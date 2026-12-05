import type { ReactNode } from 'react'
import './Notice.css'

export type NoticeTone = 'info' | 'success' | 'warning' | 'error'

const ICON: Record<NoticeTone, string> = { info: 'i', success: '✓', warning: '!', error: '×' }
const LABEL: Record<NoticeTone, string> = {
  info: 'Informacja',
  success: 'Gotowe',
  warning: 'Uwaga',
  error: 'Błąd',
}

/**
 * Komunikat. error → role="alert" (ogłaszany od razu), pozostałe → role="status".
 * Ton jest podany słownie (ukryty prefiks), nie tylko kolorem.
 */
export function Notice({
  tone = 'info',
  title,
  children,
  action,
}: {
  tone?: NoticeTone
  title?: string
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className={`notice notice--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <span className="notice__icon" aria-hidden="true">
        {ICON[tone]}
      </span>
      <div className="notice__body">
        <span className="visually-hidden">{LABEL[tone]}: </span>
        {title ? <p className="notice__title">{title}</p> : null}
        {children ? <div className="notice__text">{children}</div> : null}
        {action ? <div className="notice__action">{action}</div> : null}
      </div>
    </div>
  )
}
