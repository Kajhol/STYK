import { useApi } from '../api/ApiContext.tsx'
import { MODE_LABEL, MODE_TONE, needsCount } from '../api/format.ts'
import type { Need, NeedMatches, Plan, PlanMatches } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { ActivityTile } from '../components/domain/ActivityTile.tsx'
import { shortPlace } from '../components/domain/place.ts'
import { TileShelf } from '../components/domain/TileShelf.tsx'
import { PresetPair } from '../components/domain/PresetThumb.tsx'
import { ButtonLink, EmptyState, ErrorState, Icon, LoadingState, Tag } from '../components/ui/index.ts'
import { PersonName } from '../components/domain/Polsl.tsx'
import './screens.css'

function plansCount(n: number) {
  if (n === 1) return '1 plan'
  const last = n % 10
  const lastTwo = n % 100
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? `${n} plany` : `${n} planów`
}

/** Odpowiedź silnika w jednym zdaniu: najlepsza paczka i dodatkowy czas. */
function PlanAnswer({ m }: { m?: PlanMatches }) {
  if (!m) return <span className="rcard__answer rcard__answer--wait">Liczę dopasowania…</span>
  if (!m.best) return <span className="rcard__answer rcard__answer--none">Na razie żadna potrzeba nie pasuje</span>
  return (
    <span className="rcard__answer">
      <strong>{needsCount(m.best.needs.length)}</strong> w paczce, <span className="delta delta--sm">+{m.best.deltaMinutes} min</span> przy limicie{' '}
      {m.budgetMinutes} min
    </span>
  )
}

function NeedAnswer({ m }: { m?: NeedMatches }) {
  if (!m) return <span className="rcard__answer rcard__answer--wait">Liczę dopasowania…</span>
  if (m.plans.length === 0) return <span className="rcard__answer rcard__answer--none">Czeka na pasujący plan</span>
  const best = [...m.plans].sort((a, b) => a.option.deltaMinutes - b.option.deltaMinutes)[0]
  return (
    <span className="rcard__answer">
      Pasuje <strong>{plansCount(m.plans.length)}</strong>, najbliżej: <PersonName name={best.plan.hostName} affiliation={best.plan.hostAffiliation} />, „{best.plan.title}”
    </span>
  )
}

function PlanCard({ p, m }: { p: Plan; m?: PlanMatches }) {
  return (
    <ActivityTile
      to={`/radar/plan/${p.id}`}
      mode={p.mode}
      tag={p.actionTag}
      badge={<Tag tone={MODE_TONE[p.mode]}>{MODE_LABEL[p.mode]}</Tag>}
      at={p.startAt}
      title={p.title}
      route={p.places.map((pl) => shortPlace(pl.label))}
    >
      <PlanAnswer m={m} />
    </ActivityTile>
  )
}

function NeedCard({ n, m }: { n: Need; m?: NeedMatches }) {
  // Zdjęcie czynności planu, który pasuje najlepiej (najmniej dodatkowych minut); bez dopasowania neutralny znak.
  const best = m?.plans.length ? [...m.plans].sort((a, b) => a.option.deltaMinutes - b.option.deltaMinutes)[0].plan : undefined
  const where = [n.servicePlace, n.handoverPlace].filter((pl): pl is NonNullable<typeof pl> => Boolean(pl)).map((pl) => shortPlace(pl.label))
  return (
    <ActivityTile
      to={`/radar/potrzeba/${n.id}`}
      mode={best?.mode}
      tag={best?.actionTag}
      badge={<Tag tone={n.status === 'RESERVED' ? 'green' : 'neutral'}>{n.status === 'RESERVED' ? 'Zarezerwowana' : 'Twoja potrzeba'}</Tag>}
      at={n.deadlineAt}
      atPrefix="do"
      title={n.title}
      route={[...new Set(where)]}
    >
      {n.status === 'RESERVED' ? <span className="rcard__answer">Szczegóły w zakładce Fuzje.</span> : <NeedAnswer m={m} />}
    </ActivityTile>
  )
}

/** Radar: Twoje plany i potrzeby z odpowiedzią silnika od razu na karcie. */
export function Radar() {
  usePageTitle('Radar')
  const api = useApi()
  const { userId } = useSession()
  const home = useAsync(() => api.getHome(userId), `home-${userId}`)
  const plans = home.status === 'success' ? home.data.myPlans : []
  const needs = home.status === 'success' ? home.data.myNeeds.filter((n) => n.status === 'OPEN') : []
  const planM = useAsync(() => Promise.all(plans.map((p) => api.getPlanMatches(p.id))), `pm-${userId}-${plans.map((p) => p.id).join(',')}`)
  const needM = useAsync(() => Promise.all(needs.map((n) => api.getNeedMatches(n.id))), `nm-${userId}-${needs.map((n) => n.id).join(',')}`)
  const planMatch = (id: string) => (planM.status === 'success' ? planM.data.find((m) => m.plan.id === id) : undefined)
  const needMatch = (id: string) => (needM.status === 'success' ? needM.data.find((m) => m.need.id === id) : undefined)

  const hasItems = home.status === 'success' && plans.length + home.data.myNeeds.length > 0

  return (
    <div className="page page--radar-index">
      <header className="page-head">
        <h1>Radar</h1>
        <p className="page-head__lead">Co silnik znalazł dla Twoich planów i potrzeb. Otwórz kartę, żeby zobaczyć trasę, czas i wybrać.</p>
        {hasItems ? (
          <div className="radar-hero-actions">
            <ButtonLink to="/plan/nowy" className="btn--glass-dark-solid">
              <Icon name="plus" size={15} /> Dodaj plan
            </ButtonLink>
            <ButtonLink to="/potrzeba/nowa" variant="secondary" className="btn--glass-dark">
              <Icon name="need" size={15} /> Dodaj potrzebę
            </ButtonLink>
          </div>
        ) : null}
      </header>
      {home.status === 'loading' ? <LoadingState /> : null}
      {home.status === 'error' ? <ErrorState onRetry={home.reload}>{home.error.message}</ErrorState> : null}
      {home.status === 'success' && plans.length + home.data.myNeeds.length === 0 ? (
        <EmptyState
          title="Radar nie ma jeszcze czego szukać"
          art={<PresetPair a="ksero" b="szycie" />}
          action={
            <div className="cluster">
              <ButtonLink to="/plan/nowy">Dodaj plan</ButtonLink>
              <ButtonLink to="/potrzeba/nowa" variant="secondary">
                Dodaj potrzebę
              </ButtonLink>
            </div>
          }
        >
          Dodaj to, co i tak robisz, albo to, czego potrzebujesz.
        </EmptyState>
      ) : null}
      {home.status === 'success' && plans.length > 0 ? (
        <TileShelf title="Twoje plany" count={plans.length}>
          {plans.map((p) => (
            <li key={p.id}>
              <PlanCard p={p} m={planMatch(p.id)} />
            </li>
          ))}
        </TileShelf>
      ) : null}
      {home.status === 'success' && home.data.myNeeds.length > 0 ? (
        <TileShelf title="Twoje potrzeby" count={home.data.myNeeds.length}>
          {home.data.myNeeds.map((n) => (
            <li key={n.id}>
              <NeedCard n={n} m={needMatch(n.id)} />
            </li>
          ))}
        </TileShelf>
      ) : null}
    </div>
  )
}
