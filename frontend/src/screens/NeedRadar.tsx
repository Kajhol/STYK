import { Link, useParams } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { MODE_LABEL, MODE_TONE, minutes, time } from '../api/format.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { Card, EmptyState, ErrorState, Icon, LoadingState, Tag } from '../components/ui/index.ts'
import { PresetPair, PresetThumb } from '../components/domain/PresetThumb.tsx'
import { PersonName } from '../components/domain/Polsl.tsx'
import './screens.css'

/** Radar osoby potrzebującej: pasujące plany albo czytelny stan oczekiwania (§4.1). */
export function NeedRadar() {
  const { id = '' } = useParams()
  const api = useApi()
  const { userId } = useSession()
  const res = useAsync(() => api.getNeedMatches(id, userId), `${id}|${userId}`)
  const m = res.status === 'success' ? res.data : undefined
  usePageTitle(m ? `Radar: ${m.need.title}` : 'Fusion Radar')
  return (
    <div className="page">
      <Link to="/radar" className="back-link">
        <Icon name="back" size={18} /> Radar
      </Link>
      {res.status === 'loading' ? (
        <>
          <h1 className="visually-hidden">Fusion Radar</h1>
          <LoadingState label="Szukam planów…" />
        </>
      ) : null}
      {res.status === 'error' ? (
        <>
          <h1>Fusion Radar</h1>
          <ErrorState onRetry={res.reload}>{res.error.message}</ErrorState>
        </>
      ) : null}
      {m ? (
        <>
          <header className="page-head">
            <Tag tone="blue">Twoja potrzeba</Tag>
            <h1>{m.need.title}</h1>
            <p className="muted">
              Do {time(m.need.deadlineAt)}, tryb: {m.need.allowedModes.map((x) => MODE_LABEL[x].toLowerCase()).join(' lub ')}
            </p>
          </header>
          {m.plans.length === 0 ? (
            <EmptyState title="Czekamy na pasujący plan" art={<PresetPair a="ksero" b="zakupy" />}>
              Nie pokazujemy sztucznych dopasowań. Gdy ktoś opublikuje plan, w którym da się Ci pomóc, propozycja pojawi się tutaj i w zakładce Fuzje.
            </EmptyState>
          ) : (
            <ul role="list" className="list list--cols">
              {m.plans.map(({ plan, option }) => (
                <li key={plan.id}>
                  <Card className="stack">
                    <PresetThumb tag={plan.actionTag} mode={plan.mode} size="lg" />
                    <Tag tone={MODE_TONE[plan.mode]}>{MODE_LABEL[plan.mode]}</Tag>
                    <h2>
                      <PersonName name={plan.hostName} affiliation={plan.hostAffiliation} />: {plan.title}
                    </h2>
                    <p>{option.explanation}</p>
                    <p className="muted">
                      Start {time(plan.startAt)}, {plan.places[0].label}. Dla gospodarza dodatkowo <span className="delta delta--sm">+{minutes(option.deltaMinutes)}</span> (szacunek)
                    </p>
                    <p className="muted">Gospodarz wybiera, komu pomoże. Gdy Cię wybierze, potwierdzisz to w zakładce Fuzje.</p>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
    </div>
  )
}
