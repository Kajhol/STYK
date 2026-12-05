import { useState } from 'react'
import { useApi } from '../api/ApiContext.tsx'
import { MODE_LABEL, MODE_TONE, minutes, range } from '../api/format.ts'
import type { FollowUpConsent } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { PresetPair, PresetThumb } from '../components/domain/PresetThumb.tsx'
import { TimelineView } from '../components/domain/TimelineView.tsx'
import { Card, CheckboxField, EmptyState, ErrorState, Icon, LoadingState, Tag } from '../components/ui/index.ts'
import './screens.css'

/**
 * Kolejna fuzja / Role Switch (§5). Widzisz tylko swoją zgodę; zgoda drugiej osoby nie jest ujawniana.
 * Sugestia pojawia się wyłącznie przy obustronnym opt-in i realnym dopasowaniu.
 */
export function NextFusion() {
  usePageTitle('Kolejna fuzja')
  const api = useApi()
  const { userId } = useSession()
  const [tick, setTick] = useState(0)
  const consents = useAsync(() => api.listFollowUpConsents(userId), `fc-${userId}-${tick}`)
  const suggestions = useAsync(() => api.listFollowUps(userId), `fu-${userId}-${tick}`)
  const [saving, setSaving] = useState<string>()

  async function toggle(c: FollowUpConsent) {
    setSaving(c.assignment.id)
    await api.setFollowUp(userId, c.assignment.id, !c.myOptIn)
    setSaving(undefined)
    setTick((t) => t + 1)
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Kolejna fuzja</h1>
        <p className="page-head__lead">
          Po wykonanej pomocy możesz prywatnie zaznaczyć, że chętnie spotkasz się ponownie. Druga osoba nie zobaczy Twojej decyzji.
        </p>
      </header>

      <section className="section" aria-labelledby="consents-title">
        <h2 id="consents-title">Twoje zgody</h2>
        {consents.status === 'loading' ? <LoadingState lines={2} /> : null}
        {consents.status === 'error' ? <ErrorState onRetry={consents.reload} /> : null}
        {consents.status === 'success' ? (
          consents.data.length === 0 ? (
            <EmptyState title="Brak wykonanych fuzji" level={3} art={<PresetPair a="szycie" b="gotowanie" />}>Zgoda na kolejny kontakt pojawia się po tym, jak obie strony potwierdzą wykonanie.</EmptyState>
          ) : (
            <Card className="stack">
              {consents.data.map((c) => (
                <CheckboxField
                  key={c.assignment.id}
                  label={`Chętnie spotkam się ponownie z: ${c.otherName}`}
                  hint={`Po: „${c.assignment.need.title}”. Możesz to cofnąć w każdej chwili.`}
                  checked={c.myOptIn}
                  disabled={saving === c.assignment.id}
                  onChange={() => void toggle(c)}
                />
              ))}
            </Card>
          )
        ) : null}
      </section>

      <section className="section" aria-labelledby="suggest-title" aria-live="polite">
        <h2 id="suggest-title">Sugestie</h2>
        {suggestions.status === 'success' && suggestions.data.length === 0 ? (
          <EmptyState title="Na razie brak sugestii" level={3} compact>
            Sugestia pojawi się tylko wtedy, gdy obie osoby się zgodzą i znajdzie się zgodna okazja. Pomoc jest dostępna niezależnie od tego wyboru.
          </EmptyState>
        ) : null}
        {suggestions.status === 'success'
          ? suggestions.data.map((s) => (
              <Card key={s.fromAssignmentId} tone="green" className="stack">
                <PresetThumb tag={s.plan.actionTag} mode={s.plan.mode} size="lg" />
                <div className="cluster">
                  {s.rolesSwapped ? (
                    <Tag tone="green">
                      <Icon name="swap" size={14} /> Role Switch
                    </Tag>
                  ) : null}
                  <Tag tone={MODE_TONE[s.plan.mode]}>{MODE_LABEL[s.plan.mode]}</Tag>
                </div>
                <h3>
                  {s.plan.hostName} {s.plan.title.toLowerCase()}, a {s.need.requesterName} chce się czegoś nauczyć
                </h3>
                <p>{s.explanation}</p>
                <p className="muted">
                  {range(s.plan.startAt, s.plan.baseEndAt)}, {s.plan.places[0].label}. Dodatkowo <span className="delta delta--sm">+{minutes(s.option.deltaMinutes)}</span> (szacunek)
                </p>
                <TimelineView schedule={s.option.schedule} windowEnd={s.plan.baseEndAt} />
                <p className="muted">To okazja do kontaktu, nie obowiązek. Gospodarz zdecyduje w swoim Radarze.</p>
              </Card>
            ))
          : null}
      </section>
    </div>
  )
}
