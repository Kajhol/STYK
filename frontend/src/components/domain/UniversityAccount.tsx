import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useApi } from '../../api/ApiContext.tsx'
import type { AuthProviders, Me } from '../../api/types.ts'
import { useAsync } from '../../api/useAsync.ts'
import { Button, Card, Icon, Notice, Tag } from '../ui/index.ts'

const AFFILIATION_LABEL = { student: 'Student Polsl', staff: 'Kadra Polsl' } as const

/** Komunikaty dla `?login_error=KOD` z powrotu po logowaniu (contract/api.md „Logowanie kontem Polsl”). */
function loginErrorText(code: string, msError: string | null): string {
  if (code === 'MS_DENIED' && msError === 'consent_required') {
    return 'Uczelnia wymaga zgody administratora dla aplikacji STYK. Na razie korzystaj z konta demo.'
  }
  if (code === 'MS_DENIED') return 'Logowanie zostało przerwane albo odrzucone po stronie Microsoft.'
  if (code === 'DOMAIN_NOT_ALLOWED') return 'Użyj konta @student.polsl.pl albo @polsl.pl.'
  if (code === 'WRONG_TENANT') return 'Zaloguj się kontem Politechniki Śląskiej.'
  return 'Logowanie nie powiodło się. Spróbuj ponownie.'
}

/** Odznaka konta uczelnianego: słowo + ikona, nie tylko kolor (T14). */
export function AffiliationTag({ affiliation }: { affiliation: keyof typeof AFFILIATION_LABEL }) {
  return (
    <Tag tone="green">
      <Icon name="check" size={14} /> {AFFILIATION_LABEL[affiliation]}
    </Tag>
  )
}

/**
 * Logowanie kontem Polsl przez Microsoft (benefit, nie warunek): odznaka „Student Polsl”.
 * Odznaka znaczy „zalogowany kontem uczelnianym”, nie „zweryfikowany w USOS” (CLAUDE.md zasady 3 i 7).
 * Bez logowania na serwerze albo w atrapie pokazuje tylko informację o kontach demo.
 */
export function UniversityAccount() {
  const api = useApi()
  const [params] = useSearchParams()
  const [loggingOut, setLoggingOut] = useState(false)
  const state = useAsync<{ providers: AuthProviders; me: Me | null } | null>(async () => {
    if (!api.getAuthProviders || !api.getMe) return null
    const providers = await api.getAuthProviders()
    const me = await api.getMe().catch(() => null) // brak konta demo i sesji = po prostu niezalogowany
    return { providers, me }
  }, 'university-account')

  const loginError = params.get('login_error')
  const loggedIn = params.get('login') === 'ok'

  async function handleLogout() {
    if (!api.logout) return
    setLoggingOut(true)
    try {
      await api.logout()
    } finally {
      setLoggingOut(false)
      state.reload()
    }
  }

  let body
  if (state.status === 'loading') {
    body = <p className="muted">Sprawdzam konto…</p>
  } else if (state.status === 'error') {
    body = <Notice tone="error">{state.error.message}</Notice>
  } else if (state.data === null || !state.data.providers.microsoft) {
    body = (
      <p className="muted">
        Logowanie kontem Polsl nie jest włączone na tym serwerze. Korzystasz z kont demo (dane fikcyjne).
      </p>
    )
  } else if (state.data.me?.verification) {
    const { me } = state.data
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
          Odznaka oznacza logowanie kontem uczelnianym Politechniki Śląskiej, nie weryfikację w USOS. Dopóki jesteś
          zalogowany, przełącznik kont demo nie zmienia aktora.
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
          Zaloguj się kontem <strong>@student.polsl.pl</strong> albo <strong>@polsl.pl</strong>, żeby dostać odznakę
          „Student Polsl”. Hasło wpisujesz na stronie uczelni, STYK go nie widzi. Bez logowania aplikacja działa
          tak samo.
        </p>
        <div className="actions">
          <a className="btn btn--primary" href={api.microsoftLoginUrl}>
            Zaloguj przez Microsoft (konto Polsl)
          </a>
        </div>
      </>
    )
  }

  return (
    <Card className="stack">
      <h2>Konto uczelniane</h2>
      <div aria-live="polite">
        {loginError ? (
          <Notice tone="error">{loginErrorText(loginError, params.get('ms_error'))}</Notice>
        ) : loggedIn ? (
          <Notice tone="success">Zalogowano kontem Polsl.</Notice>
        ) : null}
      </div>
      {body}
    </Card>
  )
}
