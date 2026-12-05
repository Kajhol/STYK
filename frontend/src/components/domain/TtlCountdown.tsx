import { useEffect, useState } from 'react'
import { time } from '../../api/format.ts'
import type { IsoDateTime } from '../../api/types.ts'
import { Icon } from '../ui/index.ts'
import './domain.css'

/**
 * Licznik TTL (§4.5): tylko wizualizacja, akceptację sprawdza serwer.
 * Odświeża się co 15 s. Sam licznik nie jest w aria-live (czytnik nie dostaje komunikatu co 15 s, §8);
 * osobny region ogłasza tylko zmianę stanu: zamknięcie dołączania.
 */
export function TtlCountdown({ acceptUntil, now = () => new Date() }: { acceptUntil: IsoDateTime; now?: () => Date }) {
  const [current, setCurrent] = useState(now)
  useEffect(() => {
    const t = setInterval(() => setCurrent(now()), 15_000)
    return () => clearInterval(t)
  }, [now])
  const left = Math.ceil((new Date(acceptUntil).getTime() - current.getTime()) / 60_000)
  const open = left > 0
  return (
    <>
    <p className="ttl" data-open={open || undefined}>
      <Icon name="clock" size={18} />
      {open ? (
        <span>
          Dołączanie do <strong className="num">{time(acceptUntil)}</strong>, zostało <span className="num">{left}</span> min
        </span>
      ) : (
        <span>Dołączanie zamknięte o {time(acceptUntil)}</span>
      )}
    </p>
    <span className="visually-hidden" aria-live="polite">
      {open ? '' : 'Dołączanie do tego planu jest już zamknięte.'}
    </span>
    </>
  )
}
