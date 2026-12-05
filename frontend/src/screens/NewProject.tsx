import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import type { Place, ProjectCategory } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { useSession } from '../app/session.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { ProjectThumb } from '../components/domain/ProjectThumb.tsx'
import { PROJECT_CATEGORIES, PROJECT_LABEL } from '../components/domain/projectArt.ts'
import { Button, ErrorState, Icon, LoadingState, Notice, SelectField, TextAreaField, TextField } from '../components/ui/index.ts'
import './screens.css'

/** Umiejętności wpisane po przecinku → lista bez pustych i powtórzeń. */
const parseSkills = (text: string) => [...new Set(text.split(',').map((s) => s.trim()).filter(Boolean))]

function ProjectForm({ places }: { places: Place[] }) {
  const api = useApi()
  const { userId } = useSession()
  const navigate = useNavigate()
  const [category, setCategory] = useState<ProjectCategory>('cad')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [skills, setSkills] = useState('')
  const [spots, setSpots] = useState(1)
  const [hours, setHours] = useState(2)
  const [placeId, setPlaceId] = useState(places[0]?.id ?? '')
  const [errors, setErrors] = useState<{ title?: string; skills?: string }>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const lookingFor = parseSkills(skills)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const next = {
      title: title.trim() ? undefined : 'Podaj tytuł projektu.',
      skills: lookingFor.length ? undefined : 'Wpisz przynajmniej jedną umiejętność, której szukasz.',
    }
    setErrors(next)
    if (next.title || next.skills) return
    setBusy(true)
    setError(undefined)
    try {
      const p = await api.createProject(userId, { category, title, description, lookingFor, spots, weeklyHours: hours, placeId })
      navigate(`/projekty/${p.id}`, { state: { created: true } })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <form className="add-form stack" onSubmit={(e) => void submit(e)} noValidate>
      <fieldset className="plain-fieldset">
        <legend className="field__label">Kategoria</legend>
        <div className="cat-picker">
          {PROJECT_CATEGORIES.map((c) => (
            <label key={c} className="cat-picker__option">
              <input type="radio" name="category" value={c} checked={category === c} onChange={() => setCategory(c)} />
              <ProjectThumb category={c} />
              <span>{PROJECT_LABEL[c]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <TextField label="Tytuł projektu" required value={title} onChange={(e) => setTitle(e.target.value)} error={errors?.title} placeholder="np. Uchwyt na telefon do roweru" />
      <TextAreaField
        label="Opis"
        hint="Co już masz i w czym potrzebujesz pomocy. Bez danych kontaktowych."
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        rows={4}
        maxLength={600}
      />
      <TextField
        label="Kogo szukasz?"
        hint="Umiejętności rozdziel przecinkami, np. FreeCAD, druk 3D."
        required
        value={skills}
        onChange={(e) => setSkills(e.target.value)}
        error={errors?.skills}
      />
      {lookingFor.length ? (
        <p className="pcard__skills" aria-label="Podgląd umiejętności">
          {lookingFor.map((s) => (
            <span key={s} className="skill">
              {s}
            </span>
          ))}
        </p>
      ) : null}
      <div className="add-form__row add-form__row--2">
        <SelectField label="Ile osób szukasz" value={spots} onChange={(e) => setSpots(Number(e.target.value))}>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </SelectField>
        <SelectField label="Czas w tygodniu (szacunek)" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
          {[1, 2, 3, 4, 6, 8].map((n) => (
            <option key={n} value={n}>
              ok. {n} h
            </option>
          ))}
        </SelectField>
      </div>
      <SelectField label="Gdzie się spotykacie" hint="Tylko publiczne punkty kampusu." value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
        {places.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </SelectField>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div>
        <Button type="submit" disabled={busy}>
          {busy ? 'Dodaję…' : 'Dodaj projekt'}
        </Button>
      </div>
    </form>
  )
}

export function NewProject() {
  usePageTitle('Nowy projekt')
  const api = useApi()
  const places = useAsync(() => api.listPlaces(), 'places')
  return (
    <div className="page">
      <Link to="/projekty" className="back-link">
        <Icon name="back" size={18} /> Projekty
      </Link>
      <header className="page-head">
        <h1>Szukasz ludzi do projektu?</h1>
        <p className="page-head__lead">Opisz, co robisz i jakich umiejętności brakuje. Zgłoszenia zobaczysz tylko Ty i sam zdecydujesz, kogo przyjąć.</p>
      </header>
      {places.status === 'loading' ? <LoadingState /> : null}
      {places.status === 'error' ? <ErrorState onRetry={places.reload}>{places.error.message}</ErrorState> : null}
      {places.status === 'success' ? <ProjectForm places={places.data} /> : null}
    </div>
  )
}
