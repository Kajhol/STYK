import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { useAsync } from '../api/useAsync.ts'
import { usePageTitle } from '../app/usePageTitle.ts'
import { PreferencesForm } from '../components/domain/PreferencesForm.tsx'
import '../components/domain/domain.css'
import { ButtonLink, Circles, ErrorState, LoadingState, SelectField } from '../components/ui/index.ts'
import './screens.css'

export function Start() {
  usePageTitle('Start')
  const api = useApi()
  const navigate = useNavigate()
  const me = useAsync(() => api.getMe(), 'me')
  const [busy, setBusy] = useState(false)

  return (
    <main id="main" className="start">
      <header className="page-head">
        <Circles size={64} />
        <h1>Witaj w STYK</h1>
        <p className="page-head__lead">
          Wpisujesz, co dziś robisz albo czego potrzebujesz. STYK szuka sposobów, by ludzie obok mogli sobie pomóc, w granicach,
          które sama lub sam ustawiasz.
        </p>
      </header>

      {me.status === 'loading' ? <LoadingState /> : null}
      {me.status === 'error' ? <ErrorState onRetry={me.reload}>{me.error.message}</ErrorState> : null}
      {me.status === 'success' ? (
        <>
          <div className="prefs">
            <SelectField label="Społeczność" defaultValue="campus" hint="W pilocie jest jedna społeczność.">
              <option value="campus">{me.data.communityName}</option>
            </SelectField>
          </div>
          <PreferencesForm
            initial={me.data.preferences}
            submitLabel="Zapisz i zaczynam"
            busy={busy}
            onSubmit={async (p) => {
              setBusy(true)
              await api.updatePreferences(p)
              navigate('/')
            }}
            secondary={
              <ButtonLink to="/" variant="ghost">
                Pomiń, ustawię później
              </ButtonLink>
            }
          />
        </>
      ) : null}
    </main>
  )
}
