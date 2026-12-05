import type { HTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import './Card.css'

type Tone = 'default' | 'green' | 'blue' | 'amber'

type CardOwnProps = {
  tone?: Tone
  /** Stan błędu (np. propozycja nieaktualna, konflikt 409). Treść błędu podaj w karcie tekstem. */
  invalid?: boolean
  /** Wyszarzona, nieaktywna karta (np. wygasła). */
  disabled?: boolean
  children: ReactNode
}

function cls(tone: Tone, invalid?: boolean, disabled?: boolean, extra?: string) {
  return ['card', tone !== 'default' ? `card--${tone}` : '', invalid ? 'card--invalid' : '', disabled ? 'card--disabled' : '', extra ?? '']
    .filter(Boolean)
    .join(' ')
}

/** Karta bez linku: nie reaguje na hover. */
export function Card({ tone = 'default', invalid, disabled, className, children, ...rest }: CardOwnProps & HTMLAttributes<HTMLElement>) {
  return (
    <article className={cls(tone, invalid, disabled, className)} aria-disabled={disabled || undefined} {...rest}>
      {children}
    </article>
  )
}

/** Cała karta jest linkiem: unosi się o 2px na hover, ma pierścień focus. */
export function CardLink({ tone = 'default', invalid, disabled, className, children, ...rest }: CardOwnProps & LinkProps) {
  if (disabled) {
    return (
      <div className={cls(tone, invalid, true, className)} aria-disabled="true">
        {children}
      </div>
    )
  }
  return (
    <Link className={cls(tone, invalid, false, `card--link ${className ?? ''}`)} {...rest}>
      {children}
    </Link>
  )
}
