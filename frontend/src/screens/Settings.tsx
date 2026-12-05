import { useState } from 'react'
import { useApi } from '../api/ApiContext.tsx'
import { useAsync } from '../api/useAsync.ts'
import { usePageTitle } from '../app/usePageTitle.ts'
import { PreferencesForm } from '../components/domain/PreferencesForm.tsx'
import { Button, Card, ErrorState, LoadingState, Notice } from '../components/ui/index.ts'
import './screens.css'

export function Settings() {
  usePageTitle('Ustawienia')
  const api = useApi()
  const me = useAsync(() => api.getMe(), 'me')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  return (
    <div className="page">
      <header className="page-head">
        <h1>Ustawienia</h1>
        <p className="page-head__lead">Twoje granice. Zmieniasz je, kiedy chcesz; nie potrzebujesz powodu.</p>
      </header>

      <section className="section" aria-labelledby="limits">
        <h2 id="limits">Granice i formy kontaktu</h2>
        {me.status === 'loading' ? <LoadingState label="Wczytuję ustawienia…" /> : null}
        {me.status === 'error' ? <ErrorState onRetry={me.reload}>{me.error.message}</ErrorState> : null}
        {me.status === 'success' ? (
          <PreferencesForm
            initial={me.data.preferences}
            submitLabel="Zapisz granice"
            busy={busy}
            onSubmit={async (p) => {
              setBusy(true)
              setSaved(false)
              await api.updatePreferences(p)
              setBusy(false)
              setSaved(true)
            }}
          />
        ) : null}
        <div aria-live="polite">{saved ? <Notice tone="success">Granice zapisane.</Notice> : null}</div>
      </section>

      <section className="section" aria-labelledby="safety">
        <h2 id="safety">Bezpieczeństwo i prywatność</h2>
        <Card className="stack">
          <p>Inni widzą tylko Twoje imię i rolę w konkretnej propozycji. Nie widzą Twoich granic ani odmów.</p>
          <div className="actions">
            <Button variant="secondary" disabled aria-describedby="safety-soon">
              Zablokuj osobę
            </Button>
            <Button variant="secondary" disabled aria-describedby="safety-soon">
              Zgłoś problem
            </Button>
          </div>
          <p id="safety-soon" className="muted">
            Blokowanie i zgłaszanie zadziała po podłączeniu API.
          </p>
        </Card>
      </section>
    </div>
  )
}
