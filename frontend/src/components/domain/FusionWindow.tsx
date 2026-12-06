import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useApi } from '../../api/ApiContext.tsx'
import { API_ERROR_TITLE, money, range, STATUS_LABEL, STATUS_TONE, time } from '../../api/format.ts'
import { ApiError } from '../../api/services.ts'
import type {
  Assignment,
  FusionWindow,
  JoinDraft,
  JoinInput,
  JoinPreview,
  MyFusionWindow,
  Plan,
  ScheduleItem,
  TakenSlot,
  WindowCheck,
} from '../../api/types.ts'
import { useSession } from '../../app/session.tsx'
import { Button, Icon, Notice, SelectField, StepperField, Tag, TextField } from '../ui/index.ts'
import { shortPlace } from './place.ts'
import { PersonAvatar, PersonName } from './Polsl.tsx'
import { RouteView } from './RouteView.tsx'
import { StatusIcon } from './StatusIcon.tsx'
import { TimelineView } from './TimelineView.tsx'
import { TtlCountdown } from './TtlCountdown.tsx'
import './FusionWindow.css'

const MIN = 60_000
const plus = (iso: string, minutes: number) => new Date(new Date(iso).getTime() + minutes * MIN).toISOString()
const windowEnd = (plan: Plan) => plus(plan.baseEndAt, plan.extraBudgetMinutes)

/** „3 miejsca”, „1 miejsce”, „5 miejsc”. */
function spots(n: number) {
  if (n === 1) return '1 miejsce'
  const last = n % 10
  const lastTwo = n % 100
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? `${n} miejsca` : `${n} miejsc`
}

/** Krótki opis, gdzie dzieje się czynność: jeden punkt (Razem) albo trasa (Po drodze). */
function where(plan: Plan) {
  return plan.places.map((p) => shortPlace(p.label)).join(' → ')
}

function errorText(err: unknown) {
  if (err instanceof ApiError) {
    const fields = (err.details?.fields ?? {}) as Record<string, string>
    const first = Object.values(fields)[0]
    return { title: (err.code && API_ERROR_TITLE[err.code]) || 'Nie udało się', text: first ?? err.message }
  }
  return { title: 'Nie udało się', text: (err as Error).message }
}

/**
 * Oś okienka Razem bez nazwisk: czynność gospodarza, zajęte okna i wolny limit.
 * Zajęte okna pokazujemy jako „Zajęte”, bo dla innych liczy się czas, nie to, kto przyjdzie.
 */
function windowSchedule(plan: Plan, taken: TakenSlot[], extra: ScheduleItem[] = []): ScheduleItem[] {
  const place = plan.places[0]
  return [
    { kind: 'BASE' as const, startAt: plan.startAt, endAt: plan.baseEndAt, place, label: `${plan.hostName}: ${plan.title}` },
    ...taken.map((t) => ({ kind: 'EXTRA' as const, startAt: t.startAt, endAt: t.endAt, place, label: 'Zajęte: potwierdzona osoba' })),
    ...extra,
  ].sort((a, b) => a.startAt.localeCompare(b.startAt))
}

function Head({ plan, mine, headingId }: { plan: Plan; mine?: boolean; headingId: string }) {
  return (
    <header className="fzw__head">
      <div className="fzw__titles">
        {mine ? null : (
          <p className="fzw__who">
            <PersonAvatar name={plan.hostName} />
            <span>
              <PersonName strong name={plan.hostName} affiliation={plan.hostAffiliation} /> i tak{' '}
              {plan.mode === 'ALONG' ? 'idzie' : 'to robi'}
            </span>
          </p>
        )}
        <h3 id={headingId} className="fzw__title">
          {plan.title}
        </h3>
        {plan.mode === 'TOGETHER' ? (
          <p className="fzw__meta">
            <span>
              <Icon name="place" size={15} />
              {where(plan)}
            </span>
          </p>
        ) : null}
      </div>
    </header>
  )
}

const mins = (from: string, to: string) => Math.max(0, (new Date(to).getTime() - new Date(from).getTime()) / 60_000)

/**
 * Samo „okienko” na karcie, z danych planu: Razem to pasek czasu (czynność gospodarza, zajęte sloty
 * i otwarte okienko z wolnymi minutami), Po drodze to mini trasa z przystankami. Pod spodem miejsca
 * jako kropki i limit zakupów. Wolne minuty zawsze żółte, bo to dodatkowy czas gospodarza.
 */
function Room({
  plan,
  taken,
  freeMinutes,
  spotsLeft,
  aside,
}: {
  plan: Plan
  taken: TakenSlot[]
  freeMinutes: number
  spotsLeft: number
  /** Prawa strona ostatniego rzędu: podsumowanie i przycisk „Szczegóły”. */
  aside?: ReactNode
}) {
  const base = mins(plan.startAt, plan.baseEndAt)
  const total = base + plan.extraBudgetMinutes || 1
  const pct = (m: number) => `${Math.min(100, Math.max(0, (m / total) * 100))}%`
  const usedSpots = Math.max(0, plan.maxRequests - spotsLeft)
  const stops = plan.places
  return (
    <div className="fzw-window">
      <p className="fzw-window__time">
        <time dateTime={plan.startAt}>{time(plan.startAt)}</time>
        <span className="fzw-window__until">
          – <time dateTime={plan.baseEndAt}>{time(plan.baseEndAt)}</time>
        </span>
        <span className="fzw-window__free">
          <span className="delta delta--sm">+{freeMinutes} min</span>
          <span className="fzw-window__free-label">wolne z {plan.extraBudgetMinutes}</span>
        </span>
      </p>
      {plan.mode === 'TOGETHER' ? (
        <div className="fzw-strip" aria-hidden="true">
          <span className="fzw-strip__base" style={{ width: pct(base) }} />
          <span className="fzw-strip__open" style={{ left: pct(base), width: pct(plan.extraBudgetMinutes) }} />
          {taken.map((t) => (
            <span
              key={t.startAt}
              className="fzw-strip__taken"
              style={{ left: pct(mins(plan.startAt, t.startAt)), width: pct(mins(t.startAt, t.endAt)) }}
            />
          ))}
        </div>
      ) : (
        <div className="fzw-route" role="img" aria-label={`Trasa: ${stops.map((pl) => pl.label).join(' → ')}`}>
          <span className="fzw-route__line" />
          <span className="fzw-route__stops">
            {stops.map((pl, i) => (
              <span key={`${pl.id}-${i}`} className="fzw-route__stop" />
            ))}
          </span>
          <span className="fzw-route__ends">
            <span>{shortPlace(stops[0]?.label ?? '')}</span>
            {stops.length > 1 ? <span>{shortPlace(stops[stops.length - 1].label)}</span> : null}
          </span>
        </div>
      )}
      <div className="fzw-window__foot">
        <ul role="list" className="fzw__room">
          <li>
            <span className="fzw-seats" aria-hidden="true">
              {Array.from({ length: plan.maxRequests }, (_, i) => (
                <span key={i} className={i < usedSpots ? 'fzw-seats__dot fzw-seats__dot--taken' : 'fzw-seats__dot'} />
              ))}
            </span>
            <strong>{spotsLeft ? `${spots(spotsLeft)} wolne` : 'komplet'}</strong>
          </li>
          {plan.maxCostGrosz > 0 ? (
            <li>
              <span className="fzw__room-label">zakupy do</span>
              <strong>{money(plan.maxCostGrosz)}</strong>
            </li>
          ) : null}
        </ul>
        {aside ? <div className="fzw-window__aside">{aside}</div> : null}
      </div>
    </div>
  )
}

/** Odpowiedź silnika jednym zdaniem: okno i koszt dla gospodarza albo powód, dla którego się nie da. */
function EngineLine({ check, host, pending }: { check?: WindowCheck; host: string; pending?: boolean }) {
  if (!check || pending) {
    return (
      <p className="fzw-engine" data-state="wait">
        <Icon name="hourglass" size={16} /> Silnik sprawdza, czy się zmieścisz…
      </p>
    )
  }
  if (!check.fits) {
    return (
      <p className="fzw-engine" data-state="no">
        <Icon name="alert" size={16} />
        <span>
          <strong>Nie zmieści się.</strong> {check.reason}
        </span>
      </p>
    )
  }
  return (
    <p className="fzw-engine" data-state="yes">
      <Icon name="check" size={16} />
      <span>
        Twoje okno <strong className="num">{time(check.startAt!)}–{time(check.endAt!)}</strong>, dla: {host}{' '}
        <span className="delta delta--sm">+{check.extraMinutes} min</span> <span className="fzw-engine__est">(szacunek)</span>
      </span>
    </p>
  )
}

/* ===================== Cudze okienko: dołączanie ===================== */

function JoinForm({ w, onJoined, onClose }: { w: FusionWindow; onJoined: (a: Assignment) => void; onClose: () => void }) {
  const api = useApi()
  const { userId } = useSession()
  const plan = w.plan
  const along = plan.mode === 'ALONG'
  const stops = [...plan.places, ...(plan.allowedDetourPlaces ?? [])]
  const [tag, setTag] = useState(plan.capabilities[0]?.tag ?? '')
  const [title, setTitle] = useState('')
  const [titleError, setTitleError] = useState<string>()
  const [mins, setMins] = useState(along ? 2 : 10)
  const [service, setService] = useState((plan.places.length > 2 ? plan.places[1] : plan.places[0]).id)
  const [handover, setHandover] = useState(plan.places[plan.places.length - 1].id)
  const [costZl, setCostZl] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ title: string; text: string }>()
  const [preview, setPreview] = useState<{ key: string; data?: JoinPreview; error?: string }>()

  const draft: JoinDraft = {
    title: title.trim(),
    capabilityTag: tag,
    serviceMinutes: Number.isFinite(mins) ? mins : 0,
    ...(along ? { servicePlaceId: service, handoverPlaceId: handover } : {}),
    ...(plan.maxCostGrosz > 0 ? { estimatedCostGrosz: Math.round(costZl * 100), maxCostGrosz: Math.round(costZl * 100) } : {}),
  }
  // Podgląd nie zależy od treści opisu, więc pisanie nie wywołuje silnika przy każdej literze.
  const previewKey = JSON.stringify({ ...draft, title: '' })

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      const input: JoinInput = { need: { ...(JSON.parse(previewKey) as JoinDraft), title: 'Podgląd prośby' } }
      api.previewJoin(userId, plan, input).then(
        (data) => active && setPreview({ key: previewKey, data }),
        (err: unknown) => active && setPreview({ key: previewKey, error: errorText(err).text }),
      )
    }, 250)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [api, userId, plan, previewKey])

  const current = preview?.key === previewKey ? preview : undefined
  const fits = Boolean(current?.data?.fits)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!draft.title) {
      setTitleError(along ? 'Napisz, co mam po drodze załatwić.' : 'Napisz, co chcesz zrobić.')
      return
    }
    setBusy(true)
    setError(undefined)
    try {
      onJoined(await api.joinPlan(userId, plan, { need: draft }))
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  const option = current?.data?.option
  const you = option?.schedule.filter((s) => s.kind === 'EXTRA') ?? []

  return (
    <form className="fzw-join" onSubmit={(e) => void submit(e)} noValidate>
      <fieldset className="fzw-join__caps">
        <legend className="field__label">Z czego chcesz skorzystać?</legend>
        <div className="fzw-join__cap-list">
          {plan.capabilities.map((c) => (
            <label key={c.tag} className="fzw-cap">
              <input type="radio" name={`cap-${plan.id}`} value={c.tag} checked={tag === c.tag} onChange={() => setTag(c.tag)} />
              <span>{c.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <TextField
        label={along ? 'Co mam po drodze załatwić?' : 'Co chcesz zrobić?'}
        placeholder={along ? 'np. kupić wodę 1,5 l' : 'np. skrócić nogawki'}
        value={title}
        maxLength={120}
        error={titleError}
        onChange={(e) => {
          setTitle(e.target.value)
          setTitleError(undefined)
        }}
      />
      <StepperField
        label={along ? 'Ile to zajmie na miejscu?' : 'Ile minut potrzebujesz?'}
        hint="Szacunek. Silnik dopasuje okno do wolnego limitu gospodarza."
        value={mins}
        onChangeValue={setMins}
        min={1}
        max={along ? 15 : 60}
        unit="min"
      />
      {along ? (
        <div className="fzw-join__places">
          <SelectField label="Gdzie po drodze?" value={service} onChange={(e) => setService(e.target.value)}>
            {stops.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </SelectField>
          <SelectField label="Gdzie odbierzesz?" value={handover} onChange={(e) => setHandover(e.target.value)}>
            {plan.places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </SelectField>
        </div>
      ) : null}
      {plan.maxCostGrosz > 0 ? (
        <StepperField
          label="Kwota zakupu"
          hint={`Jawna kwota, najwyżej ${money(plan.maxCostGrosz)}. Rozliczenie poza aplikacją, bez danych płatniczych.`}
          value={costZl}
          onChangeValue={setCostZl}
          min={0}
          max={Math.floor(plan.maxCostGrosz / 100) + 20}
          unit="zł"
        />
      ) : null}

      <div className="fzw-preview" aria-live="polite">
        {current?.error ? (
          <p className="fzw-engine" data-state="no">
            <Icon name="alert" size={16} /> {current.error}
          </p>
        ) : (
          <EngineLine check={current?.data} host={plan.hostName} pending={!current} />
        )}
      </div>
      {fits && option ? (
        along ? (
          <RouteView mode="ALONG" schedule={option.schedule} />
        ) : (
          <TimelineView
            schedule={windowSchedule(
              plan,
              w.taken,
              you.map((s) => ({ ...s, label: 'Ty: ' + (draft.title || 'Twoja prośba') })),
            )}
            windowEnd={windowEnd(plan)}
          />
        )
      ) : null}

      {error ? (
        <Notice tone="error" title={error.title}>
          {error.text}
        </Notice>
      ) : null}
      <div className="fzw-join__actions">
        <Button type="submit" disabled={busy || !fits}>
          {busy ? 'Wysyłam…' : 'Poproś o dołączenie'}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Anuluj
        </Button>
      </div>
      <p className="fzw__fine">
        Prośba to Twoja zgoda. {plan.hostName} zdecyduje; odmowa jest bez konsekwencji, a czas rezerwujemy dopiero po obu zgodach.
      </p>
    </form>
  )
}

function MyRequest({ a }: { a: Assignment }) {
  const waitingForMe = a.requesterDecision === 'PENDING'
  return (
    <div className="fzw-mine">
      <Tag tone={STATUS_TONE[a.status]}>
        <StatusIcon status={a.status} /> {waitingForMe ? 'Nowy termin czeka na Ciebie' : a.status === 'CONFIRMED' ? 'Potwierdzone' : `Czeka na zgodę: ${a.plan.hostName}`}
      </Tag>
      <p>
        „{a.need.title}”, <span className="num">{range(a.proposedStartAt, a.proposedEndAt)}</span>
      </p>
      <Link to={`/fuzje/${a.id}`} className="fzw__link">
        {waitingForMe ? 'Zdecyduj' : 'Szczegóły'} <Icon name="arrow" size={14} />
      </Link>
    </div>
  )
}

/** Okienko innej osoby: co robi, ile ma wolnego, co silnik dopasował z Twoich potrzeb, „Dołącz”. */
export function WindowCard({ w, onChanged }: { w: FusionWindow; onChanged: () => void }) {
  const api = useApi()
  const { userId } = useSession()
  const headingId = useId()
  const bodyId = useId()
  // Karty, które czekają na Ciebie, są od razu otwarte; reszta zwinięta do samego okienka.
  const [expanded, setExpanded] = useState(w.suggestions.length > 0 || Boolean(w.myRequest))
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<Assignment>()
  const [error, setError] = useState<{ title: string; text: string }>()
  const plan = w.plan
  const request = sent ?? w.myRequest
  const full = w.spotsLeft === 0

  async function joinWith(needId: string) {
    setBusy(true)
    setError(undefined)
    try {
      setSent(await api.joinPlan(userId, plan, { needId }))
      onChanged()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className={`fzw fzw--${plan.mode.toLowerCase()}`} aria-labelledby={headingId}>
      <div className="fzw__top">
        <Head plan={plan} headingId={headingId} />
        {plan.capabilities.length ? (
          <ul role="list" className="fzw__offers" aria-label="Co udostępnia">
            {plan.capabilities.map((c) => (
              <li key={c.tag}>{c.label}</li>
            ))}
          </ul>
        ) : null}
        <Room
          plan={plan}
          taken={w.taken}
          freeMinutes={w.freeMinutes}
          spotsLeft={w.spotsLeft}
          aside={
            <>
              {!expanded ? (
                w.myRequest ? (
                  <Tag tone="green">Twoja prośba wysłana</Tag>
                ) : w.suggestions.length ? (
                  <Tag tone="blue">Pasuje Twoja potrzeba</Tag>
                ) : null
              ) : null}
              <button
                type="button"
                className="fzw__toggle"
                aria-expanded={expanded}
                aria-controls={bodyId}
                onClick={() => setExpanded((v) => !v)}
              >
                <span>{expanded ? 'Zwiń' : 'Szczegóły'}</span>
                <Icon name="arrow" size={14} />
                <span className="visually-hidden">: {plan.title}</span>
              </button>
            </>
          }
        />
      </div>
      <div id={bodyId} className="fzw__collapse" data-open={expanded || undefined} inert={!expanded}>
        <div className="fzw__clip">
      <div className="fzw__body">
      {plan.mode === 'TOGETHER' && !open ? (
        <details className="fzw__more">
          <summary>Pokaż oś czasu</summary>
          <TimelineView schedule={windowSchedule(plan, w.taken)} windowEnd={windowEnd(plan)} />
        </details>
      ) : null}
      <TtlCountdown acceptUntil={plan.acceptUntil} />

      {request ? (
        <>
          {sent ? (
            <Notice tone="success" title="Prośba wysłana">
              {plan.hostName} zobaczy ją w Fuzjach. Czas zarezerwujemy dopiero po zgodzie obu stron.
            </Notice>
          ) : null}
          <MyRequest a={request} />
        </>
      ) : (
        <>
          {w.suggestions.map((s) => (
            <div key={s.need.id} className="fzw-suggest">
              <p className="fzw-suggest__kicker">
                <Icon name="match" size={16} /> Silnik dopasował Twoją potrzebę
              </p>
              <p className="fzw-suggest__need">„{s.need.title}”</p>
              <EngineLine
                host={plan.hostName}
                check={{
                  fits: true,
                  code: null,
                  reason: null,
                  startAt: s.option.schedule.find((x) => x.needId === s.need.id)?.startAt ?? s.option.schedule[0].startAt,
                  endAt: s.option.schedule.filter((x) => x.needId === s.need.id).at(-1)?.endAt ?? s.option.schedule.at(-1)!.endAt,
                  extraMinutes: s.option.deltaMinutes,
                  moved: false,
                }}
              />
              <Button disabled={busy} onClick={() => void joinWith(s.need.id)} aria-label={`Poproś o dołączenie z potrzebą: ${s.need.title}`}>
                {busy ? 'Wysyłam…' : 'Poproś o dołączenie'}
              </Button>
            </div>
          ))}
          {error ? (
            <Notice tone="error" title={error.title}>
              {error.text}
            </Notice>
          ) : null}
          {open ? (
            <JoinForm
              w={w}
              onClose={() => setOpen(false)}
              onJoined={(a) => {
                setSent(a)
                setOpen(false)
                onChanged()
              }}
            />
          ) : (
            <Button
              variant={w.suggestions.length ? 'secondary' : 'primary'}
              disabled={full}
              onClick={() => setOpen(true)}
              aria-label={`${plan.mode === 'ALONG' ? 'Poproś po drodze' : 'Dołącz'}: ${plan.hostName}, ${plan.title}`}
            >
              <Icon name="plus" size={15} />
              {full ? 'Komplet' : plan.mode === 'ALONG' ? 'Poproś po drodze' : 'Dołącz'}
              {w.suggestions.length && !full ? ' z czymś innym' : ''}
            </Button>
          )}
        </>
      )}
      </div>
        </div>
      </div>
    </article>
  )
}

/* ===================== Moje okienko: prośby i decyzje ===================== */

function RequestRow({ a, check, onDecided }: { a: Assignment; check: WindowCheck; onDecided: (text: { tone: 'success' | 'error' | 'info'; title: string; text: string }) => void }) {
  const api = useApi()
  const { userId } = useSession()
  const [busy, setBusy] = useState(false)
  const who = a.need.requesterName
  const cheaper = check.fits && check.extraMinutes !== null && check.extraMinutes < a.extraMinutes

  async function decide(action: 'accept' | 'decline') {
    setBusy(true)
    try {
      const next = await api.decide(userId, a.id, action, a.version)
      if (action === 'decline') onDecided({ tone: 'info', title: 'Odrzucono', text: `${who} nie dostanie oceny ani powodu. Potrzeba wraca do puli.` })
      else if (next.status === 'CONFIRMED')
        onDecided({
          tone: 'success',
          title: 'Potwierdzone przez obie strony',
          text: `${who}: ${range(next.proposedStartAt, next.proposedEndAt)}. Zarezerwowano +${next.extraMinutes} min z Twojego limitu.`,
        })
      else
        onDecided({
          tone: 'info',
          title: 'Nowy termin wysłany',
          text: `Silnik przesunął okno na ${time(next.proposedStartAt)}–${time(next.proposedEndAt)}. ${who} musi go potwierdzić, zanim cokolwiek zarezerwujemy.`,
        })
    } catch (err) {
      onDecided({ tone: 'error', ...errorText(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="fzw-req" data-fits={check.fits ? 'yes' : 'no'}>
      <PersonAvatar name={who} />
      <div className="fzw-req__body">
        <p className="fzw-req__what">
          <PersonName strong name={who} affiliation={a.need.requesterAffiliation} />: {a.need.title}
        </p>
        <p className="fzw-req__when num">
          {check.fits && check.startAt && check.endAt ? `${time(check.startAt)}–${time(check.endAt)}` : `${time(a.proposedStartAt)}–${time(a.proposedEndAt)}`}
          {a.plan.mode === 'ALONG' && a.need.servicePlace ? `, ${shortPlace(a.need.servicePlace.label)}` : ''}
          {a.estimatedCostGrosz ? `, ${money(a.estimatedCostGrosz)}` : ''}
        </p>
        <p className="fzw-req__engine">
          {!check.fits ? (
            <>
              <Tag tone="error">
                <Icon name="alert" size={13} /> Nie mieści się
              </Tag>{' '}
              {check.reason}
            </>
          ) : check.moved ? (
            <>
              <Tag tone="amber">
                <Icon name="hourglass" size={13} /> Nowy termin
              </Tag>{' '}
              Ktoś zajął wcześniejsze okno: {who} potwierdzi {time(check.startAt!)}–{time(check.endAt!)} jeszcze raz.
            </>
          ) : (
            <>
              <Tag tone="green">
                <Icon name="check" size={13} /> Mieści się
              </Tag>{' '}
              <span className="delta delta--sm">+{check.extraMinutes} min</span>
              {cheaper ? (
                <span className="fzw-req__cheaper">
                  {' '}
                  przy prośbie było +{a.extraMinutes}: po potwierdzonych osobach nie czekasz
                </span>
              ) : null}
            </>
          )}
        </p>
      </div>
      <div className="fzw-req__actions">
        <Button disabled={busy || !check.fits} onClick={() => void decide('accept')} aria-label={`${check.moved ? 'Zaproponuj nowy termin' : 'Przyjmij'}: ${who}`}>
          {check.moved ? 'Zaproponuj termin' : 'Przyjmij'}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => void decide('decline')} aria-label={`Odrzuć: ${who}`}>
          Odrzuć
        </Button>
      </div>
    </li>
  )
}

/** Twoje okienko: kto prosi o dołączenie, czy silnik mówi, że to się zmieści, i kto już jest. */
export function MyWindowCard({ w, onChanged }: { w: MyFusionWindow; onChanged: () => void }) {
  const headingId = useId()
  const bodyId = useId()
  // Karty, które czekają na Ciebie, są od razu otwarte; reszta zwinięta do samego okienka.
  const [expanded, setExpanded] = useState(w.requests.length > 0)
  const [msg, setMsg] = useState<{ tone: 'success' | 'error' | 'info'; title: string; text: string }>()
  const plan = w.plan
  const confirmed = w.assignments.filter((a) => a.status === 'CONFIRMED' || a.status === 'COMPLETED')
  const schedule = windowSchedule(plan, [], [
    ...confirmed.map((a) => ({
      kind: 'EXTRA' as const,
      startAt: a.proposedStartAt,
      endAt: a.proposedEndAt,
      place: plan.places[0],
      label: `${a.need.requesterName}: ${a.need.title}`,
      needId: a.need.id,
    })),
  ])

  return (
    <article className={`fzw fzw--mine fzw--${plan.mode.toLowerCase()}`} aria-labelledby={headingId}>
      <div className="fzw__top">
        <Head plan={plan} mine headingId={headingId} />
        <Room
          plan={plan}
          taken={w.taken}
          freeMinutes={w.freeMinutes}
          spotsLeft={w.spotsLeft}
          aside={
            <>
              {!expanded ? (
                w.requests.length ? <Tag tone="amber">Prośby: {w.requests.length}</Tag> : null
              ) : null}
              <button
                type="button"
                className="fzw__toggle"
                aria-expanded={expanded}
                aria-controls={bodyId}
                onClick={() => setExpanded((v) => !v)}
              >
                <span>{expanded ? 'Zwiń' : 'Szczegóły'}</span>
                <Icon name="arrow" size={14} />
                <span className="visually-hidden">: {plan.title}</span>
              </button>
            </>
          }
        />
      </div>
      <div id={bodyId} className="fzw__collapse" data-open={expanded || undefined} inert={!expanded}>
        <div className="fzw__clip">
      <div className="fzw__body">
      {plan.mode === 'TOGETHER' ? (
        <details className="fzw__more">
          <summary>Pokaż oś czasu</summary>
          <TimelineView schedule={schedule} windowEnd={windowEnd(plan)} />
        </details>
      ) : null}
      <TtlCountdown acceptUntil={plan.acceptUntil} />

      <section className="fzw-reqs" aria-label={`Prośby o dołączenie: ${plan.title}`}>
        {w.requests.length ? (
          <h4 className="fzw-reqs__title">
            Prośby o dołączenie <span className="fzw-reqs__count">{w.requests.length}</span>
          </h4>
        ) : null}
        <div aria-live="polite">
          {msg ? (
            <Notice tone={msg.tone} title={msg.title}>
              {msg.text}
            </Notice>
          ) : null}
        </div>
        {w.requests.length ? (
          <ul role="list" className="fzw-req-list">
            {w.requests.map((r) => (
              <RequestRow
                key={r.assignment.id}
                a={r.assignment}
                check={r.check}
                onDecided={(m) => {
                  setMsg(m)
                  onChanged()
                }}
              />
            ))}
          </ul>
        ) : (
          <p className="fzw__quiet">Jeszcze nikt nie prosi o dołączenie. Okienko widać w Fuzjach, dopóki trwa dołączanie.</p>
        )}
      </section>

      {w.assignments.length ? (
        <section className="fzw-reqs" aria-label={`Już w okienku: ${plan.title}`}>
          <h4 className="fzw-reqs__title">W tym okienku</h4>
          <ul role="list" className="fzw-in">
            {w.assignments.map((a) => (
              <li key={a.id}>
                <Link to={`/fuzje/${a.id}`} className="fzw-in__row">
                  <span className="num">
                    {time(a.proposedStartAt)}–{time(a.proposedEndAt)}
                  </span>
                  <span className="fzw-in__who">
                    {a.need.requesterName}: {a.need.title}
                  </span>
                  <Tag tone={STATUS_TONE[a.status]}>
                    <StatusIcon status={a.status} /> {a.requesterDecision === 'PENDING' ? `Czeka na: ${a.need.requesterName}` : STATUS_LABEL[a.status]}
                  </Tag>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Link to={`/radar/plan/${plan.id}`} className="fzw__radar">
        Paczka potrzeb w Radarze <Icon name="arrow" size={14} />
      </Link>
      </div>
        </div>
      </div>
    </article>
  )
}
