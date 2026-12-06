import { useCallback, useEffect, useState } from 'react'
import { useApi } from '../../api/ApiContext.tsx'
import { time } from '../../api/format.ts'
import type { IsoDateTime } from '../../api/types.ts'
import { Icon } from '../ui/index.ts'
import './domain.css'

/**
 * Licznik TTL (§4.5): tylko wizualizacja, akceptację sprawdza serwer.
 * Odświeża się co 15 s i respektuje zegar demo serwera (`api.now`). Sam licznik nie jest w aria-live
 * (czytnik nie dostaje komunikatu co 15 s, §8); osobny region ogłasza tylko zmianę stanu: zamknięcie dołączania.
 */
export function TtlCountdown({ acceptUntil, now }: { acceptUntil: IsoDateTime; now?: () => Date }) {
  const api = useApi()
  const getNow = useCallback(() => (now ? now() : api.now ? api.now() : new Date()), [now, api])
  const [current, setCurrent] = useState(getNow)
  useEffect(() => {
    const t = setInterval(() => setCurrent(getNow()), 15_000)
    return () => clearInterval(t)
  }, [getNow])
  const left = Math.ceil((new Date(acceptUntil).getTime() - current.getTime()) / 60_000)
  const open = left > 0
  return (
    <>
    <p className="ttl" data-open={open || undefined}>
      <Icon name="clock" size={18} />
      {open ? (
        <span>
          Dołączanie do <strong className="num">{time(acceptUntil)}</strong>, zostało <span className="num">{duration(left)}</span>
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

/** „45 min”, „2 h”, „20 h 14 min”: długie okna czytelne bez liczenia minut. */
function duration(min: number): string {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? `${h} h ${m} min` : `${h} h`
}
