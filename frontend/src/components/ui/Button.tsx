import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import './Button.css'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost'

type CommonProps = {
  variant?: ButtonVariant
  /** Na całą szerokość kontenera (np. główna akcja na telefonie). */
  block?: boolean
  /** Stan błędu: np. akcja nie powiodła się; opis błędu przekaż przez aria-describedby. */
  invalid?: boolean
  children: ReactNode
}

function classes(variant: ButtonVariant, block?: boolean, extra?: string) {
  return ['btn', `btn--${variant}`, block ? 'btn--block' : '', extra ?? ''].filter(Boolean).join(' ')
}

export function Button({
  variant = 'primary',
  block,
  invalid,
  className,
  type = 'button',
  children,
  ...rest
}: CommonProps & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={classes(variant, block, className)}
      aria-invalid={invalid || undefined}
      {...rest}
    >
      {children}
    </button>
  )
}

/** Link wyglądający jak przycisk (nawigacja, nie akcja). */
export function ButtonLink({
  variant = 'primary',
  block,
  className,
  children,
  ...rest
}: Omit<CommonProps, 'invalid'> & LinkProps) {
  return (
    <Link className={classes(variant, block, className)} {...rest}>
      {children}
    </Link>
  )
}
