import type { IconName } from '../components/ui/Icon.tsx'
import type { AssignmentStatus, Decision, IsoDateTime, Mode, RejectionCode } from './types.ts'

const TZ = 'Europe/Warsaw'
const timeFmt = new Intl.DateTimeFormat('pl-PL', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
const dayFmt = new Intl.DateTimeFormat('pl-PL', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' })

export const time = (iso: IsoDateTime) => timeFmt.format(new Date(iso))

export function dayTime(iso: IsoDateTime): string {
  return `${dayFmt.format(new Date(iso))}, ${time(iso)}`
}

export function range(start: IsoDateTime, end: IsoDateTime): string {
  return `${dayFmt.format(new Date(start))}, ${time(start)}–${time(end)}`
}

export const minutes = (n: number) => `${n} min`

/** Kwoty trzymamy w groszach (§6). */
export function money(grosz: number): string {
  return new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' }).format(grosz / 100)
}

export function needsCount(n: number): string {
  if (n === 1) return '1 potrzeba'
  const lastTwo = n % 100
  const last = n % 10
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return `${n} potrzeby`
  return `${n} potrzeb`
}

export const MODE_LABEL: Record<Mode, string> = { ALONG: 'Po drodze', TOGETHER: 'Razem' }
export const MODE_HINT: Record<Mode, string> = {
  ALONG: 'Pomogę Ci po drodze',
  TOGETHER: 'Użyjmy tego razem',
}

export const STATUS_LABEL: Record<AssignmentStatus, string> = {
  PROPOSED: 'Zaproponowana',
  PARTIALLY_ACCEPTED: 'Czeka na drugą zgodę',
  CONFIRMED: 'Potwierdzona',
  COMPLETED: 'Wykonana',
  DECLINED: 'Odrzucona',
  CANCELLED: 'Anulowana',
  EXPIRED: 'Wygasła',
}

export const STATUS_TONE: Record<AssignmentStatus, 'neutral' | 'green' | 'blue' | 'amber' | 'error'> = {
  PROPOSED: 'amber',
  PARTIALLY_ACCEPTED: 'amber',
  CONFIRMED: 'green',
  COMPLETED: 'blue',
  DECLINED: 'neutral',
  CANCELLED: 'neutral',
  EXPIRED: 'error',
}

export const STATUS_ICON: Record<AssignmentStatus, IconName> = {
  PROPOSED: 'hourglass',
  PARTIALLY_ACCEPTED: 'hourglass',
  CONFIRMED: 'check',
  COMPLETED: 'checkDouble',
  DECLINED: 'cancel',
  CANCELLED: 'cancel',
  EXPIRED: 'alert',
}

export const DECISION_LABEL: Record<Decision, string> = {
  PENDING: 'decyzja jeszcze nie zapadła',
  ACCEPTED: 'zgoda',
  DECLINED: 'odmowa',
}

export const DECISION_ICON: Record<Decision, IconName> = {
  PENDING: 'hourglass',
  ACCEPTED: 'check',
  DECLINED: 'cancel',
}

export const API_ERROR_TITLE: Record<string, string> = {
  PLAN_EXPIRED: 'Termin dołączania wygasł',
  NEED_RESERVED: 'Potrzeba jest już zarezerwowana',
  VERSION_CONFLICT: 'Propozycja się zmieniła',
  OVER_BUDGET: 'Przekroczony limit czasu',
  FORBIDDEN: 'Brak uprawnień',
  NOT_FOUND: 'Nie znaleziono',
  UNAUTHENTICATED: 'Wybierz konto demo',
}

export const REJECTION_LABEL: Record<RejectionCode, string> = {
  PLACE_NOT_ALLOWED: 'Punkt spoza planu',
  OVER_BUDGET: 'Ponad limit czasu',
  OVER_COST: 'Ponad limit kosztu',
  TIME_WINDOW: 'Nie mieści się w czasie',
  MODE_MISMATCH: 'Inny tryb',
  TAG_MISMATCH: 'Inny rodzaj pomocy',
  CAPACITY: 'Brak miejsc',
  PLAN_EXPIRED: 'Plan już wygasł',
  NEED_RESERVED: 'Potrzeba ma już fuzję',
  BLOCKED: 'Niedostępne',
}

/** Adresy dwóch ekranów Fuzji: /fuzje/razem (Together) i /fuzje/po-drodze (Along). */
export const MODE_PATH: Record<Mode, string> = { TOGETHER: '/fuzje/razem', ALONG: '/fuzje/po-drodze' }

/** Kolor tabliczki trybu: zielona linia = Po drodze, niebieska = Razem. */
export const MODE_TONE: Record<Mode, 'green' | 'blue'> = { ALONG: 'green', TOGETHER: 'blue' }
