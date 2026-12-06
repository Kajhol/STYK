import { useState } from 'react'
import { Navigate, NavLink, useLocation } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { MODE_HINT, MODE_LABEL, MODE_PATH, needsCount } from '../api/format.ts'
import type { Assignment, AssignmentStatus, Mode } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { AssignmentCard } from '../components/domain/AssignmentCard.tsx'
import { MyWindowCard, WindowCard } from '../components/domain/FusionWindow.tsx'
import { PresetPair } from '../components/domain/PresetThumb.tsx'
import { ButtonLink, EmptyState, ErrorState, Icon, LoadingState, Notice, Tabs } from '../components/ui/index.ts'
import './screens.css'

const COPY: Record<Mode, { lead: string; others: string; othersLead: string; mine: string; empty: string; emptyText: string; add: string }> = {
  TOGETHER: {
    lead: 'Ktoś i tak szyje, gotuje albo się uczy. Dołącz do jego okienka: sprzęt i umiejętność są już na miejscu.',
    others: 'Okienka, do których możesz dołączyć',
    othersLead: 'Czynności innych osób w publicznych punktach kampusu. Silnik od razu liczy, czy i kiedy się zmieścisz.',
    mine: 'Twoje okienka',
    empty: 'Teraz nikt nie udostępnia okienka',
    emptyText: 'Gdy ktoś opublikuje czynność, którą możecie zrobić razem, pojawi się tutaj. Możesz też sam udostępnić swoją.',
    add: 'Udostępnij swoje okienko',
  },
  ALONG: {
    lead: 'Ktoś i tak idzie do Żabki, na ksero albo na wydział. Poproś o drobiazg po drodze; silnik policzy, ile minut go to kosztuje.',
    others: 'Ktoś i tak idzie',
    othersLead: 'Wyjścia innych osób po publicznych punktach kampusu. Prośba dotyczy tylko punktów na ich trasie.',
    mine: 'Twoje wyjścia',
    empty: 'Teraz nikt nie wychodzi',
    emptyText: 'Gdy ktoś opublikuje wyjście, pojawi się tutaj. Możesz też dodać swoje i pomóc komuś po drodze.',
    add: 'Dodaj swoje wyjście',
  },
}

const GROUPS: { id: string; label: string; statuses: AssignmentStatus[]; empty: string }[] = [
  { id: 'pending', label: 'Do decyzji', statuses: ['PROPOSED', 'PARTIALLY_ACCEPTED'], empty: 'Nic nie czeka na zgodę.' },
  { id: 'confirmed', label: 'Potwierdzone', statuses: ['CONFIRMED'], empty: 'Brak potwierdzonych fuzji.' },
  { id: 'done', label: 'Wykonane', statuses: ['COMPLETED'], empty: 'Jeszcze nic nie zostało wykonane.' },
  { id: 'closed', label: 'Zamknięte', statuses: ['DECLINED', 'CANCELLED', 'EXPIRED'], empty: 'Brak odrzuconych ani anulowanych.' },
]

/** Czy przypisanie czeka na decyzję tej osoby (to samo liczy znaczek w menu). */
const waitsFor = (a: Assignment, userId: string) =>
  (a.status === 'PROPOSED' || a.status === 'PARTIALLY_ACCEPTED') &&
  (a.plan.hostId === userId ? a.hostDecision === 'PENDING' : a.requesterDecision === 'PENDING')

function List({ items, empty, userId }: { items: Assignment[]; empty: string; userId: string }) {
  if (!items.length) return <EmptyState title={empty} compact />
  return (
    <ul role="list" className="atile-grid atile-grid--3">
      {items.map((a) => (
        <li key={a.id}>
          <AssignmentCard assignment={a} userId={userId} />
        </li>
      ))}
    </ul>
  )
}

/** /fuzje: otwiera ekran trybu, w którym coś czeka na Twoją decyzję; inaczej „Razem”. */
export function FusionsIndex() {
  usePageTitle('Fuzje')
  const api = useApi()
  const { userId } = useSession()
  const state = useLocation().state
  const res = useAsync(() => api.listAssignments(userId), `asg-index-${userId}`)
  if (res.status === 'loading') {
    return (
      <div className="page page--fusions">
        <header className="page-head">
          <h1>Fuzje</h1>
        </header>
        <LoadingState />
      </div>
    )
  }
  const pending = res.status === 'success' ? res.data.find((a) => waitsFor(a, userId)) : undefined
  return <Navigate to={MODE_PATH[pending?.plan.mode ?? 'TOGETHER']} replace state={state} />
}

function ModeSwitch({ counts }: { counts: Record<Mode, number> }) {
  return (
    <nav className="fz-switch" aria-label="Tryb fuzji">
      {(['TOGETHER', 'ALONG'] as Mode[]).map((m) => (
        <NavLink key={m} to={MODE_PATH[m]} className={`fz-switch__item fz-switch__item--${m.toLowerCase()}`}>
          <span className="fz-switch__icon" aria-hidden="true">
            <Icon name={m === 'ALONG' ? 'route' : 'match'} size={20} />
          </span>
          <span className="fz-switch__text">
            <span className="fz-switch__label">{MODE_LABEL[m]}</span>
            <span className="fz-switch__hint">{MODE_HINT[m]}</span>
          </span>
          {counts[m] > 0 ? (
            <span className="fz-switch__badge">
              {counts[m]}
              <span className="visually-hidden"> do decyzji</span>
            </span>
          ) : null}
        </NavLink>
      ))}
    </nav>
  )
}

/**
 * Fuzje w jednym trybie (§3.1, §3.2): okienka innych z dołączaniem, Twoje okienka z prośbami i Twoje fuzje.
 * Wariant pośredni: czynności, nie profile; każde „Dołącz” liczy silnik na aktualnych rezerwacjach.
 */
export function Fusions({ mode }: { mode: Mode }) {
  usePageTitle(`Fuzje: ${MODE_LABEL[mode]}`)
  const api = useApi()
  const { userId } = useSession()
  const proposed = (useLocation().state as { proposed?: number } | null)?.proposed
  const [tick, setTick] = useState(0)
  const windows = useAsync(() => api.listWindows(userId, mode), `win-${userId}-${mode}-${tick}`)
  const asg = useAsync(() => api.listAssignments(userId), `asg-${userId}-${tick}`)
  const [tab, setTab] = useState<string>()
  const reload = () => setTick((t) => t + 1)
  const copy = COPY[mode]

  const all = asg.status === 'success' ? asg.data : []
  const counts: Record<Mode, number> = {
    TOGETHER: all.filter((a) => a.plan.mode === 'TOGETHER' && waitsFor(a, userId)).length,
    ALONG: all.filter((a) => a.plan.mode === 'ALONG' && waitsFor(a, userId)).length,
  }
  // Każda fuzja w jednym miejscu: fuzje z moich aktywnych okienek są na karcie okienka, reszta w skrzynce.
  const mineIds = new Set(windows.status === 'success' ? windows.data.mine.map((w) => w.plan.id) : [])
  const inbox = all.filter((a) => a.plan.mode === mode && !(a.plan.hostId === userId && mineIds.has(a.plan.id)))
  const ready = asg.status === 'success' && windows.status !== 'loading'

  return (
    <div className={`page page--fusions page--fz fz--${mode.toLowerCase()}`}>
      <header className="page-head">
        <h1>Fuzje</h1>
        <p className="page-head__lead">{copy.lead}</p>
        <ModeSwitch counts={counts} />
      </header>

      {proposed ? (
        <Notice tone="success" title="Propozycja wysłana">
          {needsCount(proposed)} czeka na zgodę osób potrzebujących. Przełącz konto demo, żeby odpowiedzieć za nie.
        </Notice>
      ) : null}

      {windows.status === 'loading' ? <LoadingState label="Silnik zbiera okienka…" /> : null}
      {windows.status === 'error' ? <ErrorState onRetry={windows.reload}>{windows.error.message}</ErrorState> : null}

      {windows.status === 'success' && windows.data.mine.length ? (
        <section className="fz-section" aria-labelledby="fz-mine">
          <div className="fz-section__head">
            <h2 id="fz-mine">{copy.mine}</h2>
            <p className="muted">Prośby innych z oceną silnika. Przyjmujesz tylko to, co się zmieści; odmowa bez konsekwencji.</p>
          </div>
          <ul role="list" className="fz-grid">
            {windows.data.mine.map((w) => (
              <li key={w.plan.id}>
                <MyWindowCard w={w} onChanged={reload} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {windows.status === 'success' ? (
        <section className="fz-section" aria-labelledby="fz-others">
          <div className="fz-section__head">
            <h2 id="fz-others">{copy.others}</h2>
            <p className="muted">{copy.othersLead}</p>
          </div>
          {windows.data.windows.length ? (
            <ul role="list" className="fz-grid">
              {windows.data.windows.map((w) => (
                <li key={w.plan.id}>
                  <WindowCard w={w} onChanged={reload} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title={copy.empty}
              level={3}
              art={mode === 'ALONG' ? <PresetPair a="zakupy" b="ksero" /> : <PresetPair a="szycie" b="gotowanie" />}
              action={<ButtonLink to="/plan/nowy">{copy.add}</ButtonLink>}
            >
              {copy.emptyText}
            </EmptyState>
          )}
        </section>
      ) : null}

      <section className="fz-section" aria-labelledby="fz-inbox">
        <div className="fz-section__head">
          <h2 id="fz-inbox">Twoje fuzje: {MODE_LABEL[mode].toLowerCase()}</h2>
          <p className="muted">Pomoc, o którą prosisz, propozycje dla Ciebie i to, co już się wydarzyło. Każda potrzeba ma osobną zgodę.</p>
        </div>
        {asg.status === 'loading' ? <LoadingState /> : null}
        {asg.status === 'error' ? <ErrorState onRetry={asg.reload}>{asg.error.message}</ErrorState> : null}
        {ready ? (
          <Tabs
            label={`Status fuzji: ${MODE_LABEL[mode]}`}
            // Domyślnie pierwsza niepusta zakładka, żeby nie otwierać pustej listy.
            selected={tab ?? GROUPS.find((g) => inbox.some((a) => g.statuses.includes(a.status)))?.id ?? 'pending'}
            onSelect={setTab}
            items={GROUPS.map((g) => {
              const items = inbox.filter((a) => g.statuses.includes(a.status))
              return { id: g.id, label: g.label, count: items.length, panel: <List items={items} empty={g.empty} userId={userId} /> }
            })}
          />
        ) : null}
      </section>
    </div>
  )
}
