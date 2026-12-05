import { useState, type CSSProperties } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { ApiError } from '../api/services.ts'
import { formatTimeRange, STATUS_LABEL, STATUS_TONE } from '../api/format.ts'
import type { Opportunity } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { usePageTitle } from '../app/usePageTitle.ts'
import { RoleList } from '../components/domain/RoleList.tsx'
import '../components/domain/domain.css'
import { Button, Card, ErrorState, Icon, LoadingState, Notice, Tag } from '../components/ui/index.ts'
import './screens.css'

export function OpportunityDetail() {
  const { id = '' } = useParams()
  const location = useLocation()
  const fromConfirm = Boolean((location.state as { fromConfirm?: boolean } | null)?.fromConfirm)
  const api = useApi()
  const loaded = useAsync(() => api.getOpportunity(id), id)
  const [override, setOverride] = useState<Opportunity>()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ tone: 'success' | 'error' | 'info'; text: string }>()

  const opp = override ?? (loaded.status === 'success' ? loaded.data : undefined)
  usePageTitle(opp?.title ?? 'Propozycja')
  const mine = opp?.roles.find((r) => r.isMe)

  async function decide(response: 'YES' | 'NO' | 'REVOKED') {
    if (!opp) return
    setBusy(true)
    setResult(undefined)
    try {
      const updated = await api.consent(opp.id, response, opp.version)
      setOverride(updated)
      setResult(
        response === 'YES'
          ? {
              tone: 'success',
              text:
                updated.status === 'ACCEPTED'
                  ? 'Wszyscy się zgodzili. Propozycja jest przyjęta.'
                  : 'Twoja zgoda jest zapisana. Czekamy na pozostałe osoby.',
            }
          : response === 'NO'
            ? { tone: 'info', text: 'Odmowa zapisana. Inne osoby nie zobaczą jej jako oceny.' }
            : { tone: 'info', text: 'Zgoda wycofana. Propozycja jest anulowana.' },
      )
    } catch (err) {
      const conflict = err instanceof ApiError && err.status === 409
      setResult({ tone: 'error', text: conflict ? err.message : 'Nie udało się zapisać decyzji. Spróbuj ponownie.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <Link to="/mozliwosci" className="back-link">
        <Icon name="back" size={18} /> Możliwości
      </Link>

      {loaded.status === 'loading' && !opp ? (
        <>
          <h1 className="visually-hidden">Propozycja</h1>
          <LoadingState label="Wczytuję propozycję…" lines={5} />
        </>
      ) : null}
      {loaded.status === 'error' && !opp ? (
        <>
          <h1>Propozycja</h1>
          <ErrorState title="Nie udało się wczytać propozycji" onRetry={loaded.reload}>
            {loaded.error.message}
          </ErrorState>
        </>
      ) : null}

      {opp ? (
        <>
          {fromConfirm ? (
            <Notice tone="success" title="Potwierdzenie zapisane">
              Dzięki temu ta propozycja stała się możliwa. Zdecyduj, czy w nią wchodzisz.
            </Notice>
          ) : null}

          <header className="page-head">
            <div className="cluster">
              <Tag tone={STATUS_TONE[opp.status]}>{STATUS_LABEL[opp.status]}</Tag>
              <Tag>{opp.templateId}</Tag>
            </div>
            <h1>{opp.title}</h1>
            <p className="page-head__lead">{opp.goal}</p>
            <ul role="list" className="opp-card__meta">
              <li>
                <Icon name="clock" size={16} />
                {formatTimeRange(opp.startAt, opp.endAt)}
              </li>
              <li>
                <Icon name="place" size={16} />
                {opp.zone.name}
              </li>
            </ul>
          </header>

          <div className="detail">
            <div className="stack" style={{ '--stack-gap': 'var(--s-6)' } as CSSProperties}>
              <section className="section" aria-labelledby="why">
                <h2 id="why">Dlaczego to dopasowanie</h2>
                <ul className="bullets">
                  {opp.explanation.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </section>
              <section className="section" aria-labelledby="roles">
                <h2 id="roles">Role</h2>
                <RoleList roles={opp.roles} />
              </section>
            </div>

            <aside className="detail__aside stack" aria-label="Warunki i decyzja">
              <Card tone="blue" className="section">
                <h2>Warunki</h2>
                <ul className="bullets">
                  {opp.conditions.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </Card>

              <Card className="decision" invalid={result?.tone === 'error'}>
                <h2>Twoja decyzja</h2>
                <div aria-live="polite">
                  {result ? <Notice tone={result.tone}>{result.text}</Notice> : null}
                </div>
                {opp.status === 'PROPOSED' && mine?.consent === 'PENDING' ? (
                  <div className="actions">
                    <Button onClick={() => void decide('YES')} disabled={busy} invalid={result?.tone === 'error'}>
                      {busy ? 'Zapisuję…' : 'Akceptuję propozycję'}
                    </Button>
                    <Button variant="secondary" onClick={() => void decide('NO')} disabled={busy}>
                      Nie teraz
                    </Button>
                  </div>
                ) : null}
                {opp.status === 'ACCEPTED' || (opp.status === 'PROPOSED' && mine?.consent === 'YES') ? (
                  <div className="actions">
                    <Button variant="secondary" onClick={() => void decide('REVOKED')} disabled={busy}>
                      Wycofaj zgodę
                    </Button>
                  </div>
                ) : null}
                <p className="muted">Odmowa i wycofanie są prywatne. Nie ma kar ani długu przysługi.</p>
              </Card>
            </aside>
          </div>
        </>
      ) : null}
    </div>
  )
}
