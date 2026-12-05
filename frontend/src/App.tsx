import { useEffect, useState } from 'react'
import { getHealth } from './api/client.ts'
import './App.css'

type ApiState = 'checking' | 'ok' | 'error'

const LABELS: Record<ApiState, string> = {
  checking: 'Sprawdzam…',
  ok: 'Działa',
  error: 'Brak połączenia z API',
}

async function fetchApiState(signal?: AbortSignal): Promise<ApiState> {
  try {
    const data = await getHealth(signal)
    return data.status === 'ok' ? 'ok' : 'error'
  } catch {
    return 'error'
  }
}

export default function App() {
  const [api, setApi] = useState<ApiState>('checking')

  useEffect(() => {
    const controller = new AbortController()
    fetchApiState(controller.signal).then((state) => {
      if (!controller.signal.aborted) setApi(state)
    })
    return () => controller.abort()
  }, [])

  function recheck() {
    setApi('checking')
    void fetchApiState().then(setApi)
  }

  return (
    <>
      <header className="app-header">
        <div className="wrap">
          <a className="skip-link" href="#top">
            Przejdź do treści
          </a>
          <a className="wordmark" href="/" aria-label="STYK, strona główna">
            STYK<span>.</span>
          </a>
        </div>
      </header>

      <main id="top" className="app-main">
        <div className="wrap">
          <section className="intro">
            <h1>Podaj dalej więcej niż rzecz.</h1>
            <p className="muted">
              Szkielet aplikacji. Ekrany dopasowań, zgód i symulatora powstają w kolejnych taskach.
            </p>
          </section>

          <section className="card status" aria-live="polite">
            <div>
              <p className="status__label muted">Status API</p>
              <p className="status__value">
                <span className="status__dot" data-state={api} aria-hidden="true" />
                {LABELS[api]}
              </p>
            </div>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={recheck}
              disabled={api === 'checking'}
            >
              Sprawdź ponownie
            </button>
          </section>
        </div>
      </main>
    </>
  )
}
