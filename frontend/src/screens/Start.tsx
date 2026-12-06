import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { MODE_HINT, MODE_LABEL, STATUS_LABEL, time } from '../api/format.ts'
import type { Assignment, Habit, Home, MatchOption, Mode, Need, Plan, Preset } from '../api/types.ts'
import { useAsync, type AsyncState } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { CampusMap, MapLegend, type MapLine, type MapMarker } from '../components/domain/CampusMap.tsx'
import { StatusIcon } from '../components/domain/StatusIcon.tsx'
import { ButtonLink, Card, EmptyState, ErrorState, Icon, LoadingState } from '../components/ui/index.ts'
import { PRESET_IMAGE } from '../components/domain/presetArt.ts'
import { PresetPair, PresetThumb } from '../components/domain/PresetThumb.tsx'
import type { QuickNeedTemplate } from './NewNeed.tsx'
import './screens.css'

const QUICK_NEEDS: { label: string; template: QuickNeedTemplate }[] = [
  {
    label: 'Odbiór wydruku',
    template: {
      title: 'Odebrać gotowy wydruk z ksera',
      requiredTags: ['odbior', 'wydruk'],
      allowedModes: ['ALONG'],
      placeId: 'ksero',
      handoverPlaceId: 'wydzial',
      serviceMinutes: 2,
    },
  },
  {
    label: 'Drobny zakup',
    template: {
      title: 'Kupić drobiazg po drodze',
      requiredTags: ['zakupy'],
      allowedModes: ['ALONG'],
      placeId: 'sklep',
      handoverPlaceId: 'wydzial',
      serviceMinutes: 3,
    },
  },
  {
    label: 'Naprawa ubrań',
    template: {
      title: 'Chcę naprawić ubranie',
      requiredTags: ['naprawa_odziezy'],
      allowedModes: ['TOGETHER'],
      placeId: 'pracownia',
      serviceMinutes: 10,
    },
  },
  {
    label: 'Wspólna nauka',
    template: {
      title: 'Wspólna nauka w pracowni',
      requiredTags: ['nauka'],
      allowedModes: ['TOGETHER'],
      placeId: 'pracownia',
      serviceMinutes: 20,
    },
  },
]

/** Wiersz panelu „Dziś”: godzina, co, szczegół. Cały wiersz jest linkiem. */
function DayRow({ to, at, pre, title, meta, mode, tag }: { to: string; at: string; pre?: string; title: string; meta: ReactNode; mode?: Mode; tag?: string }) {
  return (
    <li>
      <Link to={to} className={`day-row ${mode ? `day-row--${mode.toLowerCase()}` : 'day-row--need'}`}>
        <PresetThumb tag={tag} mode={mode} size="sm" />
        <span className="day-row__time">
          {pre ? <span className="day-row__pre">{pre} </span> : null}
          <time dateTime={at}>{time(at)}</time>
        </span>
        <span className="day-row__body">
          <span className="day-row__title">{title}</span>
          <span className="day-row__meta">{meta}</span>
        </span>
        <span className="day-row__go" aria-hidden="true">
          <Icon name="arrow" size={15} />
        </span>
      </Link>
    </li>
  )
}

function assignmentRow(a: Assignment, userId: string) {
  const host = a.plan.hostId === userId
  return (
    <DayRow
      key={a.id}
      to={`/fuzje/${a.id}`}
      at={a.proposedStartAt}
      title={a.need.title}
      mode={a.plan.mode}
      tag={a.plan.actionTag}
      meta={
        <>
          <StatusIcon status={a.status} /> {STATUS_LABEL[a.status]}. {host ? `Pomagasz osobie ${a.need.requesterName}` : `Pomaga ${a.plan.hostName}`},
          +{a.extraMinutes} min
        </>
      }
    />
  )
}

function planRow(p: Plan) {
  return (
    <DayRow
      key={p.id}
      to={`/radar/plan/${p.id}`}
      at={p.startAt}
      title={p.title}
      mode={p.mode}
      tag={p.actionTag}
      meta={`${MODE_LABEL[p.mode]}, limit +${p.extraBudgetMinutes} min, dołączanie do ${time(p.acceptUntil)}`}
    />
  )
}

function needRow(n: Need, m?: NeedMatch) {
  return (
    <DayRow
      key={n.id}
      to={`/radar/potrzeba/${n.id}`}
      at={n.deadlineAt}
      pre="do"
      title={n.title}
      mode={m?.plan.mode}
      tag={m?.plan.actionTag}
      meta={
        n.status === 'RESERVED'
          ? 'Zarezerwowana, szczegóły w Fuzjach'
          : m
            ? `Pasuje plan: ${m.plan.hostName}, „${m.plan.title}”, +${m.option.deltaMinutes} min dla gospodarza`
            : 'Czeka na pasujący plan'
      }
    />
  )
}

/** Co narysować na schemacie: Twoje trasy, miejsca „Razem”, potrzeby i propozycje do decyzji. */
type NeedMatch = { plan: Plan; option: MatchOption }

function mapOf(h: Home, matched: Map<string, NeedMatch>) {
  const lines: MapLine[] = []
  const markers: MapMarker[] = []
  for (const p of h.myPlans) {
    if (p.mode === 'ALONG') lines.push({ mode: 'ALONG', stops: p.places })
    for (const pl of p.places) markers.push({ place: pl, kind: p.mode === 'ALONG' ? 'stop' : 'together' })
  }
  for (const a of h.assignmentsToDecide) {
    if (a.plan.mode === 'ALONG') {
      lines.push({ mode: 'ALONG', stops: a.plan.places })
      for (const pl of a.plan.places) markers.push({ place: pl, kind: 'stop' })
    } else {
      for (const pl of a.plan.places) markers.push({ place: pl, kind: 'together' })
    }
    const at = a.need.handoverPlace ?? a.need.servicePlace
    if (at) markers.push({ place: at, kind: 'extra' })
  }
  for (const n of h.myNeeds) {
    const at = n.handoverPlace ?? n.servicePlace
    const m = matched.get(n.id)
    if (m && m.plan.mode === 'ALONG') {
      lines.push({ mode: 'ALONG', stops: m.option.schedule.map((s) => s.place) })
      for (const s of m.option.schedule) markers.push({ place: s.place, kind: s.kind === 'EXTRA' ? 'extra' : 'stop' })
    } else if (m) {
      for (const pl of m.plan.places) markers.push({ place: pl, kind: 'together' })
    }
    if (at) markers.push({ place: at, kind: m ? 'extra' : 'need' })
  }
  const routes = lines.length
  const together = markers.filter((m) => m.kind === 'together').length
  const needs = h.myNeeds.length
  const parts = [
    routes ? `${routes} ${routes === 1 ? 'trasa' : 'trasy'} po drodze` : null,
    together ? `${together} ${together === 1 ? 'miejsce' : 'miejsca'} wspólnej czynności` : null,
    needs ? `${needs} ${needs === 1 ? 'potrzeba czeka' : 'potrzeby czekają'}` : null,
  ].filter(Boolean)
  const summary = parts.length
    ? `Schemat kampusu na dziś: ${parts.join(', ')}. Szczegóły na liście „Dziś”.`
    : 'Schemat kampusu: na dziś nic nie jest zaznaczone.'
  return { lines, markers, summary }
}

/** Rząd kafli czynności: jak półka w aplikacji z filmami, przewijany palcem, kółkiem, klawiaturą (Tab) lub strzałkami. */
function PresetRail({ presets }: { presets: AsyncState<Preset[]> & { reload: () => void } }) {
  const rail = useRef<HTMLUListElement>(null)
  const scroll = (dir: 1 | -1) => {
    const el = rail.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: reduce ? 'auto' : 'smooth' })
  }
  return (
    <section className="shelf" aria-labelledby="presets-title">
      <div className="shelf__head">
        <div className="shelf__titles">
          <h2 id="presets-title">Co i tak dziś robisz?</h2>
          <p className="muted">Wybierz czynność. Podpowiemy trasę i to, w czym możesz przy okazji pomóc.</p>
        </div>
        <div className="shelf__nav">
          <button type="button" className="round-btn" onClick={() => scroll(-1)} aria-label="Przewiń czynności w lewo">
            <Icon name="back" size={20} />
          </button>
          <button type="button" className="round-btn" onClick={() => scroll(1)} aria-label="Przewiń czynności w prawo">
            <Icon name="arrow" size={20} />
          </button>
        </div>
      </div>
      {presets.status === 'loading' ? <LoadingState lines={2} label="Wczytuję gotowe czynności…" /> : null}
      {presets.status === 'error' ? <ErrorState onRetry={presets.reload}>{presets.error.message}</ErrorState> : null}
      {presets.status === 'success' ? (
        <ul role="list" className="shelf__rail" ref={rail}>
          {presets.data.map((p) => (
            <li key={p.id}>
              <Link to={`/plan/nowy?preset=${p.id}`} className={`tile tint--${p.id} tile--${p.mode.toLowerCase()}`}>
                <span className="tile__mode">{MODE_LABEL[p.mode]}</span>
              <span className="tile__go" aria-hidden="true">
                <Icon name="arrow" size={16} />
              </span>
                <span className="tile__title">{p.label}</span>
                <span className="visually-hidden">, {MODE_HINT[p.mode]}</span>
                <img src={PRESET_IMAGE[p.id]} alt="" className="tile__img" width={280} height={280} decoding="async" />
              </Link>
            </li>
          ))}
          <li>
            <Link to="/plan/nowy" className="tile tile--other">
              <span className="tile__mode">Dowolny tryb</span>
              <span className="tile__title">Coś innego</span>
              <span className="tile__hint">Opisz inny plan</span>
              <span className="tile__plus" aria-hidden="true">
                <Icon name="plus" size={32} />
              </span>
            </Link>
          </li>
        </ul>
      ) : null}
    </section>
  )
}

/**
 * Skróty z nawyków (rada mentora): „znowu wydruk?”, gdy w 7 dni były ≥3 podobne wpisy.
 * Liczy backend z własnej historii osoby; kliknięcie tylko otwiera formularz wypełniony jak ostatnio.
 */
function HabitShortcuts({ load }: { load: (userId: string) => Promise<Habit[]> }) {
  const { userId } = useSession()
  const res = useAsync(() => load(userId), `habits-${userId}`)
  if (res.status !== 'success' || res.data.length === 0) return null
  return (
    <Card className="stack">
      <h2>Znowu to samo?</h2>
      <p className="muted">Robisz to często w tym tygodniu. Skrót tylko wypełnia formularz jak ostatnio; widzisz go tylko Ty.</p>
      <div className="cluster">
        {res.data.map((h) =>
          h.kind === 'need' ? (
            <ButtonLink key={`need-${h.need.id}`} variant="secondary" to="/potrzeba/nowa" state={{ template: h.need }}>
              Znowu: {h.need.title} ({h.count}× w 7 dni)
            </ButtonLink>
          ) : (
            <ButtonLink key={`plan-${h.plan.actionTag}`} variant="secondary" to={h.plan.presetId ? `/plan/nowy?preset=${h.plan.presetId}` : '/plan/nowy'}>
              Znowu: {h.plan.title} ({h.count}× w 7 dni)
            </ButtonLink>
          ),
        )}
      </div>
    </Card>
  )
}

export function Start() {
  usePageTitle('Twój dzień')
  const api = useApi()
  const { userId } = useSession()
  const [todayLabel] = useState(() =>
    new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', weekday: 'long', day: 'numeric', month: 'long' }).format(
      api.now?.() ?? new Date(),
    ),
  )
  const presets = useAsync(() => api.listPresets(), 'presets')
  const places = useAsync(() => api.listPlaces(), 'places')
  const home = useAsync(() => api.getHome(userId), `home-${userId}`)
  const openNeeds = home.status === 'success' ? home.data.myNeeds.filter((n) => n.status === 'OPEN') : []
  const needMatches = useAsync(
    () => Promise.all(openNeeds.map((n) => api.getNeedMatches(n.id))),
    `needs-${userId}-${home.status}-${openNeeds.map((n) => n.id).join(',')}`,
  )
  // Najlepszy pasujący plan dla każdej potrzeby: najmniej dodatkowych minut (liczy silnik).
  const matched = new Map<string, NeedMatch>()
  if (needMatches.status === 'success') {
    for (const r of needMatches.data) {
      const best = [...r.plans].sort((a, b) => a.option.deltaMinutes - b.option.deltaMinutes)[0]
      if (best) matched.set(r.need.id, best)
    }
  }
  const count = home.status === 'success' ? home.data.myPlans.length + home.data.myNeeds.length + home.data.assignmentsToDecide.length : 0
  const ownCount = home.status === 'success' ? home.data.myPlans.length + home.data.myNeeds.length : 0

  return (
    <div className="page start">
      <header className="page-head start__head">
        <p className="start__date">{todayLabel}</p>
        <h1 className="start__title">Twój dzień</h1>
        <p className="page-head__lead">Zacznij od tego, co i tak robisz. Silnik podpowie, komu możesz przy okazji pomóc.</p>
        <nav className="quickbar" aria-label="Szybkie akcje">
          <Link to="/plan/nowy" className="quickbar__item">
            <span className="quickbar__icon quickbar__icon--along">
              <Icon name="route" size={22} />
            </span>
            <span className="quickbar__text">
              <span className="quickbar__title">Dodaj plan</span>
              <span className="quickbar__hint">To, co i tak dziś robisz</span>
            </span>
          </Link>
          <Link to="/potrzeba/nowa" className="quickbar__item">
            <span className="quickbar__icon">
              <Icon name="need" size={22} />
            </span>
            <span className="quickbar__text">
              <span className="quickbar__title">Dodaj potrzebę</span>
              <span className="quickbar__hint">Wydruk, zakupy, pożyczona maszyna</span>
            </span>
          </Link>
          <Link to="/radar" className="quickbar__item">
            <span className="quickbar__icon quickbar__icon--together">
              <Icon name="radar" size={22} />
            </span>
            <span className="quickbar__text">
              <span className="quickbar__title">Otwórz Radar</span>
              <span className="quickbar__hint">Co pasuje teraz</span>
            </span>
          </Link>
        </nav>
      </header>

      <PresetRail presets={presets} />

      <section className="quick-needs" aria-labelledby="quick-needs-title">
        <div className="quick-needs__head">
          <h2 id="quick-needs-title">Czego dziś potrzebujesz?</h2>
          <p className="muted">Zostaw potrzebę pasywnie — bez zobowiązań i bez odwzajemniania.</p>
        </div>
        <div className="quick-needs__chips">
          {QUICK_NEEDS.map((q) => (
            <Link key={q.label} to="/potrzeba/nowa" state={{ quickNeed: q.template }} className="quick-needs__chip">
              <span>{q.label}</span>
              <Icon name="arrow" size={14} />
            </Link>
          ))}
          <Link to="/potrzeba/nowa" className="quick-needs__chip quick-needs__chip--other">
            <Icon name="plus" size={14} />
            <span>Własna potrzeba</span>
          </Link>
        </div>
      </section>

      {api.listHabits ? <HabitShortcuts load={api.listHabits} /> : null}

      {home.status === 'success' && home.data.assignmentsToDecide.length > 0 ? (
        <Card tone="amber" className="stack">
          <div className="radar__head">
            <h2>Czeka na Twoją decyzję</h2>
            <ButtonLink to="/fuzje" variant="secondary" className="btn--glass-pill">
              Wszystkie fuzje
            </ButtonLink>
          </div>
          <ul role="list" className="day__list">
            {home.data.assignmentsToDecide.map((a) => assignmentRow(a, userId))}
          </ul>
        </Card>
      ) : null}

      <div className="start__today">
        <section className="day" aria-labelledby="timetable-title">
          <h2 id="timetable-title" className="day__title">
            Dziś
          </h2>
          {home.status === 'loading' ? <LoadingState lines={2} label="Wczytuję Twój dzień…" /> : null}
          {home.status === 'error' ? <ErrorState onRetry={home.reload}>{home.error.message}</ErrorState> : null}
          {home.status === 'success' && ownCount > 0 ? (
            <ul role="list" className="day__list">
              {home.data.myPlans.map(planRow)}
              {home.data.myNeeds.map((n) => needRow(n, matched.get(n.id)))}
            </ul>
          ) : null}
          {home.status === 'success' && ownCount === 0 && home.data.assignmentsToDecide.length > 0 ? (
            <p className="day__empty">Twoje własne plany i potrzeby pojawią się tutaj. Pilne decyzje czekają w karcie powyżej.</p>
          ) : null}
          {home.status === 'success' && count === 0 ? (
            <EmptyState
              title="Na dziś nic tu nie ma"
              level={3}
              art={<PresetPair a="wydzial" b="gotowanie" />}
              action={<ButtonLink to="/plan/nowy">Dodaj plan</ButtonLink>}
            >
              Wybierz czynność z półki albo dodaj własny plan. Pokażemy, komu możesz przy okazji pomóc.
            </EmptyState>
          ) : null}
        </section>

        <div className="start__map">
          {home.status === 'success' && places.status === 'success' ? (
            <>
              <CampusMap places={places.data} {...mapOf(home.data, matched)} emptyHint="Tu pojawi się Twoja trasa." />
              <MapLegend
                items={[
                  { kind: 'along', label: 'Po drodze' },
                  { kind: 'together', label: 'Razem' },
                  { kind: 'extra', label: 'Przystanek z fuzji' },
                  { kind: 'need', label: 'Twoja potrzeba' },
                ]}
              />
            </>
          ) : (
            <div className="cmap__canvas cmap__canvas--loading" aria-hidden="true" />
          )}
        </div>
      </div>

    </div>
  )
}
