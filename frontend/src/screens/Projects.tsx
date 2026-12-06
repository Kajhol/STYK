import { useState } from 'react'
import { Link } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import type { ProjectCategory, ProjectView } from '../api/types.ts'
import { peopleCount, projectStatus } from '../components/domain/projectArt.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { ProjectThumb } from '../components/domain/ProjectThumb.tsx'
import { PROJECT_CATEGORIES, PROJECT_LABEL } from '../components/domain/projectArt.ts'
import { ButtonLink, EmptyState, ErrorState, Icon, LoadingState, Tag } from '../components/ui/index.ts'
import { PersonName } from '../components/domain/Polsl.tsx'
import './screens.css'

function ProjectCard({ v, userId }: { v: ProjectView; userId: string }) {
  const p = v.project
  const free = Math.max(0, p.spots - p.members.length)
  const status = projectStatus(v, userId)
  return (
    <Link to={`/projekty/${p.id}`} className="pcard">
      <ProjectThumb category={p.category} size="lg" />
      <span className="pcard__body">
        <span className="pcard__top">
          <span className="pcard__cat">{PROJECT_LABEL[p.category]}</span>
          {status ? <Tag tone={status.tone}>{status.label}</Tag> : null}
        </span>
        <span className="pcard__title">{p.title}</span>
        <span className="pcard__meta">
          <PersonName name={p.ownerName} affiliation={p.ownerAffiliation} /> szuka: {free ? peopleCount(free) : 'nikogo więcej'}, ok. {p.weeklyHours} h tygodniowo (szacunek)
        </span>
        <span className="pcard__skills">
          {p.lookingFor.map((s) => (
            <span key={s} className="skill">
              {s}
            </span>
          ))}
        </span>
      </span>
    </Link>
  )
}

/** Projekty: ludzie szukają osób do projektów technicznych. Autor decyduje, kogo przyjmuje; odmowa bez konsekwencji. */
export function Projects() {
  usePageTitle('Projekty')
  const api = useApi()
  const { userId } = useSession()
  const res = useAsync(() => api.listProjects(userId), `projects-${userId}`)
  const [cat, setCat] = useState<ProjectCategory | 'all'>('all')
  const all = res.status === 'success' ? res.data : []
  const mine = all.filter((v) => v.project.ownerId === userId || v.myRequest)
  const others = all.filter((v) => !mine.includes(v) && (cat === 'all' || v.project.category === cat))

  return (
    <div className="page">
      <header className="page-head">
        <h1>Projekty</h1>
        <p className="page-head__lead">Szukasz ludzi do projektu albo chcesz do jakiegoś dołączyć? Autor sam decyduje, kogo przyjmie, a odmowa nic nie kosztuje.</p>
        <div className="radar-hero-actions">
          <ButtonLink to="/projekty/nowy" className="btn--glass-dark-solid">
            <Icon name="plus" size={15} /> Dodaj projekt
          </ButtonLink>
        </div>
      </header>

      {res.status === 'loading' ? <LoadingState /> : null}
      {res.status === 'error' ? <ErrorState onRetry={res.reload}>{res.error.message}</ErrorState> : null}

      {res.status === 'success' && mine.length ? (
        <section className="section" aria-labelledby="p-mine">
          <h2 id="p-mine">Twoje projekty i zgłoszenia</h2>
          <ul role="list" className="pgrid">
            {mine.map((v) => (
              <li key={v.project.id}>
                <ProjectCard v={v} userId={userId} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {res.status === 'success' ? (
        <section className="section" aria-labelledby="p-all">
          <div className="section__head">
            <h2 id="p-all">Szukają ludzi</h2>
            <div className="filter" role="group" aria-label="Kategoria projektu">
              {(['all', ...PROJECT_CATEGORIES] as const).map((c) => (
                <button key={c} type="button" className="filter__chip" aria-pressed={cat === c} onClick={() => setCat(c)}>
                  {c === 'all' ? 'Wszystkie' : PROJECT_LABEL[c]}
                </button>
              ))}
            </div>
          </div>
          {others.length ? (
            <ul role="list" className="pgrid">
              {others.map((v) => (
                <li key={v.project.id}>
                  <ProjectCard v={v} userId={userId} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Nikt jeszcze nie szuka ludzi w tej kategorii"
              level={3}
              art={<ProjectThumb category={cat === 'all' ? 'cad' : cat} size="md" />}
              action={<ButtonLink to="/projekty/nowy">Dodaj projekt</ButtonLink>}
            >
              Opisz swój projekt i napisz, jakich umiejętności szukasz. Pokażemy go innym osobom z kampusu.
            </EmptyState>
          )}
        </section>
      ) : null}
    </div>
  )
}
