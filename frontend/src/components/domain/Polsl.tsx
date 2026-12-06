import type { Affiliation } from '../../api/types.ts'
import { AFFILIATION_LABEL } from './polslText.ts'
import './domain.css'

/** Znak Microsoft (cztery kwadraty) do przycisku logowania kontem uczelnianym. Dekoracja; nazwa jest w tekście przycisku. */
export function MicrosoftMark({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 21 21" aria-hidden="true" focusable="false" className="ms-mark">
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  )
}

/**
 * Tag „zweryfikowany”: osoba zalogowała się kontem Polsl. Krótko na ekranie (✓ Polsl), pełne znaczenie dla czytnika.
 * Odznaka znaczy logowanie kontem uczelnianym, nie weryfikację w USOS (contract/api.md, CLAUDE.md zasady 3 i 7).
 */
export function VerifiedTag({ affiliation }: { affiliation: Affiliation }) {
  const full = `${AFFILIATION_LABEL[affiliation]}: konto potwierdzone logowaniem uczelnianym`
  return (
    <span className="verified" title={full}>
      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M12 2l2.4 1.8 3-.2 1 2.8 2.6 1.5-.6 2.9 1.3 2.7-2.3 1.9-.4 3-3 .5-1.9 2.3-2.7-1.3-2.9.6-1.5-2.6-2.8-1 .2-3L2 12l1.8-2.4-.2-3 2.8-1L7.9 3l2.9.6L12 2z" className="verified__seal" />
        <path d="M8 12.5l2.7 2.7L16.2 9.5" className="verified__check" />
      </svg>
      <span aria-hidden="true">Polsl</span>
      <span className="visually-hidden">{full}</span>
    </span>
  )
}

/** Dyskretny inicjał osoby (dekoracyjny, bez wpływu na tekst dla testów i czytnika). */
export function PersonAvatar({ name }: { name: string }) {
  const initial = name.trim().slice(0, 1).toUpperCase()
  if (!initial) return null
  return <span className="person__avatar" data-initial={initial} aria-hidden="true" />
}

/** Imię i, jeśli osoba zalogowała się kontem Polsl, tag „zweryfikowany” tuż obok. */
export function PersonName({ name, affiliation, strong = false }: { name: string; affiliation?: Affiliation | null; strong?: boolean }) {
  const label = strong ? <strong>{name}</strong> : name
  // Bez konta Polsl samo imię, bez dodatkowego elementu (tekst zdania zostaje w jednym kawałku).
  if (!affiliation) return <>{label}</>
  return (
    <span className="person">
      {label}
      <VerifiedTag affiliation={affiliation} />
    </span>
  )
}
