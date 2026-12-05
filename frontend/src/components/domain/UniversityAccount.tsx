import { useState } from 'react'
import { useApi } from '../../api/ApiContext.tsx'
import type { Affiliation } from '../../api/types.ts'
import { useUniversityAuth } from '../../app/auth.tsx'
import { Button, Card, Icon, Notice, Tag } from '../ui/index.ts'
import { MicrosoftMark } from './Polsl.tsx'
import { AFFILIATION_LABEL } from './polslText.ts'

/** Odznaka własnego konta uczelnianego: słowo + ikona, nie tylko kolor (T14). */
export function AffiliationTag({ affiliation }: { affiliation: Affiliation }) {
  return (
    <Tag>
      <Icon name="check" size={14} /> {AFFILIATION_LABEL[affiliation]}
    </Tag>
  )
}

/**
 * Ustawienia → Konto uczelniane: szczegóły logowania kontem Polsl i wylogowanie.
 * Szybkie logowanie jest też w menu u góry; komunikat po powrocie z Microsoftu pokazuje AppShell.
 * Odznaka znaczy „zalogowany kontem uczelnianym”, nie „zweryfikowany w USOS” (CLAUDE.md zasady 3 i 7).
 */
export function UniversityAccount() {
  const api = useApi()
  const auth = useUniversityAuth()
  const [loggingOut, setLoggingOut] = useState(false)

  async function handleLogout() {
    if (!api.logout) return
    setLoggingOut(true)
    try {
      await api.logout()
    } finally {
      setLoggingOut(false)
      auth.reload()
    }
  }

  let body
  if (auth.status === 'loading') {
    body = <p className="muted">Sprawdzam konto…</p>
  } else if (auth.status === 'error') {
    body = <Notice tone="error">{auth.error.message}</Notice>
  } else if (auth.data === null || !auth.data.providers.microsoft) {
    body = <p className="muted">Logowanie kontem Polsl nie jest włączone na tym serwerze. Korzystasz z kont demo (dane fikcyjne).</p>
  } else if (auth.data.me?.verification) {
    const { me } = auth.data
    const v = me.verification!
    body = (
      <>
        <div className="cluster">
          <AffiliationTag affiliation={v.affiliation} />
          <span>
            <strong>{me.displayName}</strong> ({v.email})
          </span>
        </div>
        <p className="muted">
          Przy Twoim imieniu inni zobaczą znaczek „Polsl”. Oznacza logowanie kontem uczelnianym Politechniki Śląskiej, nie
          weryfikację w USOS. Przełącznik kont demo w menu dalej działa i nie zmienia tego, kim jesteś zalogowany.
        </p>
        <div className="actions">
          <Button variant="secondary" disabled={loggingOut} onClick={() => void handleLogout()}>
            {loggingOut ? 'Wylogowuję…' : 'Wyloguj konto Polsl'}
          </Button>
        </div>
      </>
    )
  } else {
    body = (
      <>
        <p className="muted">
          Zaloguj się kontem <strong>@student.polsl.pl</strong> albo <strong>@polsl.pl</strong>, a przy Twoim imieniu pojawi się
          znaczek „Polsl”. Hasło wpisujesz na stronie uczelni, STYK go nie widzi. Bez logowania aplikacja działa tak samo.
        </p>
        <div className="actions">
          <a className="btn btn--primary ms-btn" href={api.microsoftLoginUrl}>
            <MicrosoftMark size={18} />
            Zaloguj przez Microsoft (konto Polsl)
          </a>
        </div>
      </>
    )
  }

  return (
    <Card className="stack">
      <h2>Konto uczelniane</h2>
      {body}
    </Card>
  )
}
