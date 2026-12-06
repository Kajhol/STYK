import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { MODE_HINT, MODE_LABEL, MODE_TONE, time } from '../api/format.ts'
import type { Assignment, Habit, Home, InterestFusion, MatchOption, Need, Plan, Preset } from '../api/types.ts'
import { useAsync, type AsyncState } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { CampusMap, MapLegend, type MapLine, type MapMarker } from '../components/domain/CampusMap.tsx'
import { StatusIcon } from '../components/domain/StatusIcon.tsx'
import { ButtonLink, Card, EmptyState, ErrorState, Icon, LoadingState, Tag } from '../components/ui/index.ts'
import { PRESET_IMAGE } from '../components/domain/presetArt.ts'
import { ActivityTile } from '../components/domain/ActivityTile.tsx'
import { shortPlace } from '../components/domain/place.ts'
import { TileShelf } from '../components/domain/TileShelf.tsx'
import { HowItWorks } from '../components/domain/HowItWorks.tsx'
import { PresetPair } from '../components/domain/PresetThumb.tsx'
import type { QuickNeedTemplate } from './NewNeed.tsx'
import './screens.css'

const QUICK_NEEDS: { label: string; template: QuickNeedTemplate }[] = [
  {
    label: 'Coś ze sklepu',
    template: {
      title: 'Kupić coś w Żabce',
      requiredTags: ['zakupy'],
      allowedModes: ['ALONG'],
      placeId: 'sklep',
      handoverPlaceId: 'wydzial',
      serviceMinutes: 3,
    },
  },
  {
    label: 'Podrzucić coś na wydział',
    template: {
      title: 'Podrzucić ładowarkę na wydział',
      requiredTags: ['przekazanie'],
      allowedModes: ['ALONG'],
      placeId: 'akademik',
      handoverPlaceId: 'wydzial',
      serviceMinutes: 2,
    },
  },
  {
    label: 'Pouczyć się z kimś',
    template: {
      title: 'Pouczyć się razem do kolokwium',
      requiredTags: ['nauka'],
      allowedModes: ['TOGETHER'],
      placeId: 'pracownia',
      serviceMinutes: 20,
    },
  },
]

/** Półka na Starcie pokazuje tylko codzienne czynności; niszowe (szycie, ksero) są w formularzu „Dodaj, co robisz”. */
const HOME_PRESETS = ['zakupy', 'wydzial', 'nauka', 'gotowanie']

function assignmentRow(a: Assignment, userId: string) {
  const host = a.plan.hostId === userId
  return (
    <li key={a.id}>
      <ActivityTile
        to={`/fuzje/${a.id}`}
        mode={a.plan.mode}
        tag={a.plan.actionTag}
        badge={<Tag tone="amber">Odpowiedz</Tag>}
        at={a.proposedStartAt}
        title={a.need.title}
        route={[shortPlace((a.need.handoverPlace ?? a.need.servicePlace ?? a.plan.places[0]).label)]}
        compact
      >
        <StatusIcon status={a.status} /> {host ? `Pomagasz: ${a.need.requesterName}, dołożysz` : `Pomoże Ci ${a.plan.hostName}, dołoży`}{' '}
        <span className="delta delta--sm">+{a.extraMinutes} min</span>
      </ActivityTile>
    </li>
  )
}

function planRow(p: Plan) {
  return (
    <li key={p.id}>
      <ActivityTile
        to={`/radar/plan/${p.id}`}
        mode={p.mode}
        tag={p.actionTag}
        badge={<Tag tone={MODE_TONE[p.mode]}>{MODE_LABEL[p.mode]}</Tag>}
        at={p.startAt}
        title={p.title}
        route={p.places.map((pl) => shortPlace(pl.label))}
        compact
      >
        Zapas <span className="delta delta--sm">+{p.extraBudgetMinutes} min</span>, zapisy do {time(p.acceptUntil)}
      </ActivityTile>
    </li>
  )
}

function needRow(n: Need, m?: NeedMatch) {
  return (
    <li key={n.id}>
      <ActivityTile
        to={`/radar/potrzeba/${n.id}`}
        mode={m?.plan.mode}
        tag={m?.plan.actionTag}
        badge={<Tag tone={n.status === 'RESERVED' ? 'green' : 'neutral'}>{n.status === 'RESERVED' ? 'Ktoś to bierze' : 'Twoja prośba'}</Tag>}
        at={n.deadlineAt}
        atPrefix="do"
        title={n.title}
        compact
      >
        {n.status === 'RESERVED'
          ? 'Szczegóły w Okazjach'
          : m
            ? `Może pomóc ${m.plan.hostName}: „${m.plan.title}”`
            : 'Na razie nikt nie ma tego po drodze'}
      </ActivityTile>
    </li>
  )
}

/** Co narysować na schemacie: Twoje trasy, miejsca „Razem”, potrzeby i propozycje do decyzji. */
type NeedMatch = { plan: Plan; option: MatchOption }

/** Jedna pozycja „Dziś” do pokazania na mapie: plan albo potrzeba (z dopasowanym planem, jeśli jest). */
type MapItem = { id: string; at: string; title: string; plan?: Plan; need?: Need; match?: NeedMatch }

function mapItems(h: Home, matched: Map<string, NeedMatch>): MapItem[] {
  return [
    ...h.myPlans.map((p) => ({ id: `p-${p.id}`, at: p.startAt, title: p.title, plan: p })),
    ...h.myNeeds.map((n) => ({ id: `n-${n.id}`, at: n.deadlineAt, title: n.title, need: n, match: matched.get(n.id) })),
  ].sort((x, y) => x.at.localeCompare(y.at))
}

/** „jutro ” dla pozycji z następnego dnia (sama godzina myliłaby kolejność). */
function dayPrefix(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  const days = Math.round(
    (new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
      86_400_000,
  )
  return days === 1 ? 'jutro ' : ''
}

/** Mapa pokazuje jedną pozycję naraz: wszystkie trasy dnia razem dają nieczytelną plątaninę. */
function mapOf(item: MapItem | undefined) {
  const lines: MapLine[] = []
  const markers: MapMarker[] = []
  if (!item) return { lines, markers, summary: 'Schemat kampusu: na dziś nic nie jest zaznaczone.' }
  if (item.plan) {
    const p = item.plan
    if (p.mode === 'ALONG') lines.push({ mode: 'ALONG', stops: p.places })
    for (const pl of p.places) markers.push({ place: pl, kind: p.mode === 'ALONG' ? 'stop' : 'together' })
    const where = p.places.map((pl) => pl.label).join(', potem ')
    return { lines, markers, summary: `Na mapie: „${p.title}”, ${time(p.startAt)}: ${where}.` }
  }
  const n = item.need!
  const m = item.match
  const at = n.handoverPlace ?? n.servicePlace
  if (m && m.plan.mode === 'ALONG') {
    lines.push({ mode: 'ALONG', stops: m.option.schedule.map((s) => s.place) })
    for (const s of m.option.schedule) markers.push({ place: s.place, kind: s.kind === 'EXTRA' ? 'extra' : 'stop' })
  } else if (m) {
    for (const pl of m.plan.places) markers.push({ place: pl, kind: 'together' })
  }
  if (at) markers.push({ place: at, kind: m ? 'extra' : 'need' })
  const how = m ? `może pomóc ${m.plan.hostName} („${m.plan.title}”)` : 'na razie nikt nie ma jej po drodze'
  return { lines, markers, summary: `Na mapie: Twoja prośba „${n.title}” do ${time(n.deadlineAt)}, ${how}.` }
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
          <p className="muted">Kliknij, co Cię dziś czeka. Podpowiemy trasę i komu możesz przy okazji coś ogarnąć.</p>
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
          {presets.data
            .filter((p) => HOME_PRESETS.includes(p.id))
            .sort((a, b) => HOME_PRESETS.indexOf(a.id) - HOME_PRESETS.indexOf(b.id))
            .map((p) => (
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
              <span className="tile__mode">Cokolwiek</span>
              <span className="tile__title">Coś innego</span>
              <span className="tile__hint">Opisz po swojemu</span>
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
 * Fuzje zainteresowań: dwa różne zainteresowania, jedna wspólna aktywność (np. fotografia + natura).
 * Lista z GET /ai/interest-fusions (jawna tabela par, wykonalność liczy silnik). Kafel prowadzi do zwykłego
 * przepływu: gospodarz proponuje fuzję w Radarze planu, potrzebujący widzi dopasowanie swojej potrzeby.
 */
function InterestShelf({ load }: { load: (userId: string) => Promise<InterestFusion[]> }) {
  const { userId } = useSession()
  const res = useAsync(() => load(userId), `interests-${userId}`)
  if (res.status !== 'success' || res.data.length === 0) return null
  return (
    <TileShelf
      title="Połączcie zajawki"
      count={res.data.length}
      lead="Twoja zajawka i czyjaś inna w jednym wyjściu, np. ktoś i tak idzie pobiegać, a Ty chcesz się ruszyć. Miejsce i godzinę już sprawdziliśmy; dzieje się tylko, gdy oboje się zgodzicie."
    >
      {res.data.map((f) => {
        const host = f.role === 'host'
        return (
          <li key={`${f.plan.id}-${f.need.id}`}>
            <ActivityTile
              to={host ? `/radar/plan/${f.plan.id}` : `/radar/potrzeba/${f.need.id}`}
              mode={f.plan.mode}
              tag={f.plan.actionTag}
              badge={<Tag tone="blue">{host ? 'Twój plan' : 'Twoja prośba'}</Tag>}
              at={f.plan.startAt}
              title={f.title}
              route={f.plan.places.map((pl) => shortPlace(pl.label))}
            >
              {host ? (
                <>
                  Ty: „{f.plan.title}”, {f.need.requesterName}: „{f.need.title}”
                </>
              ) : (
                <>
                  {f.plan.hostName}: „{f.plan.title}”, Ty: „{f.need.title}”
                </>
              )}
            </ActivityTile>
          </li>
        )
      })}
    </TileShelf>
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
      <p className="muted">Wrzucasz to ostatnio często, więc masz skrót. Wypełni formularz jak poprzednio, a wysyłasz dopiero Ty. Skrót widzisz tylko Ty.</p>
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
  const items = home.status === 'success' ? mapItems(home.data, matched) : []
  const [shownId, setShownId] = useState<string>()
  const shown = items.find((it) => it.id === shownId) ?? items[0]

  return (
    <div className="page start">
      <header className="page-head start__head">
        <p className="start__date">{todayLabel}</p>
        <h1 className="start__title">Twój dzień</h1>
        <p className="page-head__lead">Wrzuć, co i tak dziś robisz, a pokażemy, komu możesz przy okazji pomóc. Albo sam poproś o coś.</p>
        <nav className="quickbar" aria-label="Szybkie akcje">
          <Link to="/plan/nowy" className="quickbar__item">
            <span className="quickbar__icon quickbar__icon--along">
              <Icon name="route" size={22} />
            </span>
            <span className="quickbar__text">
              <span className="quickbar__title">Dodaj, co robisz</span>
              <span className="quickbar__hint">Żabka, wydział, nauka, obiad…</span>
            </span>
          </Link>
          <Link to="/potrzeba/nowa" className="quickbar__item">
            <span className="quickbar__icon">
              <Icon name="need" size={22} />
            </span>
            <span className="quickbar__text">
              <span className="quickbar__title">Poproś o coś</span>
              <span className="quickbar__hint">Coś ze sklepu, podrzucenie czegoś, nauka</span>
            </span>
          </Link>
          <Link to="/radar" className="quickbar__item">
            <span className="quickbar__icon quickbar__icon--together">
              <Icon name="radar" size={22} />
            </span>
            <span className="quickbar__text">
              <span className="quickbar__title">Moje sprawy</span>
              <span className="quickbar__hint">Co robisz, o co prosisz i kto pasuje</span>
            </span>
          </Link>
        </nav>
      </header>

      <HowItWorks />

      <PresetRail presets={presets} />

      <section className="quick-needs" aria-labelledby="quick-needs-title">
        <div className="quick-needs__head">
          <h2 id="quick-needs-title">Czego dziś potrzebujesz?</h2>
          <p className="muted">Wrzuć prośbę i rób swoje. Gdy ktoś będzie miał po drodze, propozycja pojawi się w Okazjach.</p>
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
            <span>Coś innego</span>
          </Link>
        </div>
      </section>

      {api.listHabits ? <HabitShortcuts load={api.listHabits} /> : null}

      {api.listInterestFusions ? <InterestShelf load={api.listInterestFusions} /> : null}

      {home.status === 'success' && home.data.assignmentsToDecide.length > 0 ? (
        <TileShelf
          title="Czeka na Ciebie"
          count={home.data.assignmentsToDecide.length}
          action={
            <ButtonLink to="/fuzje" variant="secondary" className="btn--glass-pill">
              Wszystkie
            </ButtonLink>
          }
        >
          {home.data.assignmentsToDecide.map((a) => assignmentRow(a, userId))}
        </TileShelf>
      ) : null}

      {home.status === 'success' && ownCount > 0 ? (
        <TileShelf title="Dziś" count={ownCount}>
          {items.map((it) => (it.plan ? planRow(it.plan) : needRow(it.need!, it.match)))}
        </TileShelf>
      ) : null}

      <div className="start__today start__today--wide">
        {home.status !== 'success' || ownCount === 0 ? (
          <section className="day" aria-labelledby="timetable-title">
            <h2 id="timetable-title" className="day__title">
              Dziś
            </h2>
            {home.status === 'loading' ? <LoadingState lines={2} label="Wczytuję Twój dzień…" /> : null}
            {home.status === 'error' ? <ErrorState onRetry={home.reload}>{home.error.message}</ErrorState> : null}
            {home.status === 'success' && home.data.assignmentsToDecide.length > 0 ? (
              <p className="day__empty">Tu zobaczysz, co dziś robisz i o co prosisz. Wyżej coś czeka na Twoją odpowiedź.</p>
            ) : null}
            {home.status === 'success' && count === 0 ? (
              <EmptyState
                title="Na dziś pusto"
                level={3}
                art={<PresetPair a="wydzial" b="gotowanie" />}
                action={<ButtonLink to="/plan/nowy">Dodaj, co robisz</ButtonLink>}
              >
                Kliknij, co dziś robisz, albo poproś o coś. Pokażemy, z kim się zgracie.
              </EmptyState>
            ) : null}
          </section>
        ) : null}

        <div className="start__map">
          {home.status === 'success' && places.status === 'success' ? (
            <>
              {items.length > 1 ? (
                <div className="map-pick" role="group" aria-label="Co pokazać na mapie">
                  {items.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      className="map-pick__chip"
                      aria-pressed={it.id === shown?.id}
                      onClick={() => setShownId(it.id)}
                    >
                      <span className="map-pick__time">
                        {it.need ? 'do ' : ''}
                        {dayPrefix(it.at)}
                        {time(it.at)}
                      </span>{' '}
                      {it.title}
                    </button>
                  ))}
                </div>
              ) : null}
              <CampusMap places={places.data} {...mapOf(shown)} emptyHint="Tu pojawi się Twoja trasa." />
              <MapLegend
                items={[
                  { kind: 'along', label: 'Po drodze' },
                  { kind: 'together', label: 'Razem' },
                  { kind: 'extra', label: 'Przystanek dla kogoś' },
                  { kind: 'need', label: 'Twoja prośba' },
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
