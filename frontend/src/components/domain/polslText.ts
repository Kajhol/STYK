import type { Affiliation } from '../../api/types.ts'

export const AFFILIATION_LABEL: Record<Affiliation, string> = { student: 'Student Polsl', staff: 'Kadra Polsl' }

/** Komunikaty dla `?login_error=KOD` z powrotu po logowaniu (contract/api.md „Logowanie kontem Polsl”). */
export function loginErrorText(code: string, msError: string | null): string {
  if (code === 'MS_DENIED' && msError === 'consent_required') {
    return 'Uczelnia wymaga zgody administratora dla aplikacji STYK. Na razie korzystaj z konta demo.'
  }
  if (code === 'MS_DENIED') return 'Logowanie zostało przerwane albo odrzucone po stronie Microsoft.'
  if (code === 'DOMAIN_NOT_ALLOWED') return 'Użyj konta @student.polsl.pl albo @polsl.pl.'
  if (code === 'WRONG_TENANT') return 'Zaloguj się kontem Politechniki Śląskiej.'
  return 'Logowanie nie powiodło się. Spróbuj ponownie.'
}
