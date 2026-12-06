import { useState } from 'react'
import { useApi } from '../api/ApiContext.tsx'
import { MODE_LABEL, MODE_TONE, dayTime, minutes, range } from '../api/format.ts'
import type { FollowUpConsent } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { PresetPair, PresetThumb } from '../components/domain/PresetThumb.tsx'
import { presetImage } from '../components/domain/presetArt.ts'
import { TileShelf } from '../components/domain/TileShelf.tsx'
import { RouteView } from '../components/domain/RouteView.tsx'
import { TimelineView } from '../components/domain/TimelineView.tsx'
import { ButtonLink, Card, CheckboxField, EmptyState, ErrorState, Icon, LoadingState, Notice, Tag } from '../components/ui/index.ts'
import './screens.css'

const plusMinutes = (iso: string, mins: number) => new Date(new Date(iso).getTime() + mins * 60_000).toISOString()

/**
 * Powtórka (w koncepcie: Kolejna fuzja) / Role Switch (§5).
 * Widzisz tylko swoją zgodę; jednostronna chęć ponownego kontaktu nigdy nie jest ujawniana (T12).
 * Sugestia pochodzi wyłącznie z GET /follow-ups i pojawia się tylko przy obustronnym opt-in i realnym dopasowaniu.
 */
export function NextFusion() {
  usePageTitle('Jeszcze raz')
  const api = useApi()
  const { userId } = useSession()
  const [tick, setTick] = useState(0)
  const consents = useAsync(() => api.listFollowUpConsents(userId), `fc-${userId}-${tick}`)
  const suggestions = useAsync(() => api.listFollowUps(userId), `fu-${userId}-${tick}`)
  const [saving, setSaving] = useState<string>()
  const [feedback, setFeedback] = useState<{ tone: 'info' | 'error'; text: string }>()

  async function toggle(c: FollowUpConsent) {
    const nextValue = !c.myOptIn
    setSaving(c.assignment.id)
    setFeedback(undefined)
    try {
      await api.setFollowUp(userId, c.assignment.id, nextValue)
      setFeedback({
        tone: 'info',
        text: nextValue
          ? `Zapisane. ${c.otherName} nie widzi tego wyboru.`
          : 'Odznaczone. Zmienisz zdanie, to zaznacz znowu.',
      })
      setTick((t) => t + 1)
    } catch (err) {
      setFeedback({ tone: 'error', text: (err as Error).message })
    } finally {
      setSaving(undefined)
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Jeszcze raz</h1>
        <p className="page-head__lead">
          Dobrze się Wam razem spędzało czas? Zaznacz to po cichu. Jeśli druga osoba też zaznaczy, podsuniemy Wam kolejną okazję.
        </p>
      </header>

      <section className="section" aria-labelledby="suggest-title" aria-live="polite">
        <h2 id="suggest-title">Kolejna okazja</h2>
        {suggestions.status === 'loading' ? <LoadingState label="Szukam kolejnej okazji…" lines={2} /> : null}
        {suggestions.status === 'error' ? <ErrorState onRetry={suggestions.reload}>{suggestions.error.message}</ErrorState> : null}
        {suggestions.status === 'success' && suggestions.data.length === 0 ? (
          <EmptyState title="Na razie nic" level={3} compact>
            Pojawi się tutaj, gdy oboje zaznaczycie „chętnie znowu” i znajdzie się coś, co Wam pasuje.
          </EmptyState>
        ) : null}
        {suggestions.status === 'success'
          ? suggestions.data.map((s) => {
              const isNewHost = s.plan.hostId === userId
              return (
                <Card key={s.fromAssignmentId} tone="green" className="suggest">
                  <PresetThumb tag={s.plan.actionTag} mode={s.plan.mode} size="lg" />
                  <div className="stack suggest__body">
                  <div className="cluster">
                    {s.rolesSwapped ? (
                      <Tag tone="green">
                        <Icon name="swap" size={14} /> Tym razem odwrotnie
                      </Tag>
                    ) : null}
                    <Tag tone={MODE_TONE[s.plan.mode]}>{MODE_LABEL[s.plan.mode]}</Tag>
                  </div>
                  <h3>
                    {s.plan.hostName}: {s.plan.title.toLowerCase()} · {s.need.requesterName}: {s.need.title.toLowerCase()}
                  </h3>
                  <p>{s.explanation}</p>
                  <p className="muted">
                    {range(s.plan.startAt, s.plan.baseEndAt)}, {s.plan.places[0].label}. {isNewHost ? 'Dołożysz' : `${s.plan.hostName} dołoży`} ok.{' '}
                    <span className="delta delta--sm">+{minutes(s.option.deltaMinutes)}</span>
                  </p>
                  <details className="suggest__more">
                    <summary>{s.plan.mode === 'ALONG' ? 'Pokaż trasę' : 'Pokaż plan czasu'}</summary>
                    {s.plan.mode === 'ALONG' ? (
                      <RouteView mode="ALONG" schedule={s.option.schedule} />
                    ) : (
                      <TimelineView
                        schedule={s.option.schedule}
                        windowEnd={plusMinutes(s.plan.baseEndAt, s.plan.extraBudgetMinutes)}
                      />
                    )}
                  </details>
                  <div className="actions">
                    {isNewHost ? (
                      <ButtonLink to={`/radar/plan/${s.plan.id}`} variant="secondary" className="btn--glass-pill">
                        Zobacz w Moich sprawach
                      </ButtonLink>
                    ) : (
                      <ButtonLink to={`/radar/potrzeba/${s.need.id}`} variant="secondary" className="btn--glass-pill">
                        Zobacz w Moich sprawach
                      </ButtonLink>
                    )}
                  </div>
                  <p className="muted">Jak zawsze: dzieje się dopiero, gdy oboje klikniecie „tak”.</p>
                  </div>
                </Card>
              )
            })
          : null}
      </section>

      <div aria-live="polite">{feedback ? <Notice tone={feedback.tone}>{feedback.text}</Notice> : null}</div>
      {consents.status === 'loading' ? <LoadingState lines={2} /> : null}
      {consents.status === 'error' ? <ErrorState onRetry={consents.reload}>{consents.error.message}</ErrorState> : null}
      {consents.status === 'success' && consents.data.length === 0 ? (
        <EmptyState title="Na razie pusto" level={3} art={<PresetPair a="zakupy" b="nauka" />}>
          Tu pojawią się osoby, z którymi coś razem ogarnęliście, gdy oboje potwierdzicie, że się udało.
        </EmptyState>
      ) : null}
      {consents.status === 'success' && consents.data.length > 0 ? (
        <TileShelf
          title="Z kim chętnie ponownie?"
          count={consents.data.length}
          lead="Zaznaczasz po cichu: druga osoba tego nie widzi."
        >
          {consents.data.map((c) => {
            const src = presetImage(c.assignment.plan.actionTag)
            return (
              <li key={c.assignment.id}>
                <article
                  className={`ctile ctile--${c.assignment.plan.mode.toLowerCase()} ${src ? `tint--${c.assignment.plan.actionTag}` : ''} ${c.myOptIn ? 'ctile--on' : ''}`}
                >
                  <span className="ctile__avatar" aria-hidden="true">
                    {c.otherName.slice(0, 1)}
                  </span>
                  <div className="ctile__body">
                    <h3 className="ctile__name">{c.otherName}</h3>
                    <p className="ctile__what">
                      {dayTime(c.assignment.proposedStartAt)} · „{c.assignment.need.title}”
                    </p>
                  </div>
                  <div className="ctile__switch">
                    <CheckboxField
                      label={`Chętnie znowu z: ${c.otherName}`}
                      checked={c.myOptIn}
                      disabled={saving === c.assignment.id}
                      onChange={() => void toggle(c)}
                    />
                  </div>
                </article>
              </li>
            )
          })}
        </TileShelf>
      ) : null}
    </div>
  )
}
