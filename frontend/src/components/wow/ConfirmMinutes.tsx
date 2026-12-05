import { useId } from 'react'
import { Button } from '../ui/index.ts'
import './wow.css'

export type ConfirmMinutesProps = {
  /** Pytanie z parsera, np. „Masz 5 minut na przejrzenie prostego kodu C++?”. */
  question: string
  /** Dlaczego pytamy (wyjaśnienie z silnika). */
  reason: string
  minutes: number
  busy?: boolean
  onYes: () => void
  onNo: () => void
  /** Opcjonalnie: zmień zakres zamiast TAK/NIE. */
  onEdit?: () => void
}

/**
 * WOW 1: „masz 5 minut?”. Po TAK rodzic przechodzi do propozycji dopasowania.
 * Szkielet: tylko prezentacja; decyzję i nawigację robi ekran, który go używa.
 */
export function ConfirmMinutes({ question, reason, minutes, busy, onYes, onNo, onEdit }: ConfirmMinutesProps) {
  const titleId = useId()
  return (
    <section className="wow wow--confirm" aria-labelledby={titleId}>
      <div className="wow-confirm__badge" aria-hidden="true">
        <span className="wow-confirm__minutes">{minutes}</span>
        <span className="wow-confirm__unit">min</span>
      </div>
      <h2 id={titleId} className="wow-confirm__question">
        {question}
      </h2>
      <p className="wow-confirm__reason">{reason}</p>
      <p className="muted wow-confirm__note">
        TAK tworzy ograniczoną ofertę tylko na to okno. NIE odrzuca sugestię; nikt się o tym nie dowie.
      </p>
      <div className="wow-confirm__actions">
        <Button onClick={onYes} disabled={busy}>
          {busy ? 'Zapisuję…' : `Tak, mam ${minutes} minut`}
        </Button>
        <Button variant="secondary" onClick={onNo} disabled={busy}>
          Nie tym razem
        </Button>
        {onEdit ? (
          <Button variant="ghost" onClick={onEdit} disabled={busy}>
            Zmień zakres
          </Button>
        ) : null}
      </div>
    </section>
  )
}
