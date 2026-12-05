import type { ProjectCategory, ProjectView } from '../../api/types.ts'
import cad from '../../assets/projects/cad.webp'
import elektronika from '../../assets/projects/elektronika.webp'
import programowanie from '../../assets/projects/programowanie.webp'

/** Zdjęcia kategorii projektów (wygenerowane, bez ludzi i logotypów). */
export const PROJECT_IMAGE: Record<ProjectCategory, string> = { cad, programowanie, elektronika }

export const PROJECT_LABEL: Record<ProjectCategory, string> = {
  cad: 'CAD i druk 3D',
  programowanie: 'Programowanie',
  elektronika: 'Elektronika',
}

export const PROJECT_CATEGORIES: ProjectCategory[] = ['cad', 'programowanie', 'elektronika']

/** „1 osoba”, „2 osoby”, „5 osób”. */
export function peopleCount(n: number): string {
  if (n === 1) return '1 osoba'
  const last = n % 10
  const lastTwo = n % 100
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? `${n} osoby` : `${n} osób`
}

/** Status projektu z perspektywy aktywnego konta, słowami (nie samym kolorem). */
export function projectStatus(v: ProjectView, userId: string): { label: string; tone: 'neutral' | 'green' | 'amber' } | null {
  const { project: p, myRequest, requests } = v
  if (p.ownerId === userId) {
    const pending = requests.filter((r) => r.status === 'PENDING').length
    return pending ? { label: `Twój projekt, zgłoszenia: ${pending}`, tone: 'amber' } : { label: 'Twój projekt', tone: 'neutral' }
  }
  if (myRequest?.status === 'ACCEPTED') return { label: 'Jesteś w projekcie', tone: 'green' }
  if (myRequest?.status === 'PENDING') return { label: 'Zgłoszono, czeka na decyzję', tone: 'amber' }
  if (p.status !== 'OPEN') return { label: 'Komplet osób', tone: 'neutral' }
  return null
}
