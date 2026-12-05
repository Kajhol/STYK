import type { ButtonHTMLAttributes, ReactNode } from 'react'
import './Chip.css'

type ChipTone = 'neutral' | 'green' | 'blue' | 'amber' | 'error'

/** Etykieta statusu lub tagu (nieinteraktywna). */
export function Tag({ tone = 'neutral', children }: { tone?: ChipTone; children: ReactNode }) {
  return <span className={`chip chip--static chip--${tone}`}>{children}</span>
}

/** Przełącznik wielokrotnego wyboru (np. tryby kontaktu). Stan w aria-pressed. */
export function ToggleChip({
  pressed,
  invalid,
  children,
  className,
  ...rest
}: { pressed: boolean; invalid?: boolean; children: ReactNode } & Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-pressed'
>) {
  return (
    <button
      type="button"
      className={['chip', 'chip--toggle', invalid ? 'chip--invalid' : '', className ?? ''].filter(Boolean).join(' ')}
      aria-pressed={pressed}
      aria-invalid={invalid || undefined}
      {...rest}
    >
      <span className="chip__check" aria-hidden="true">
        {pressed ? '✓' : '+'}
      </span>
      {children}
    </button>
  )
}
