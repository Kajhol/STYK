import type { ContactMode, IsoDateTime, OpportunityStatus } from './types.ts'

const TZ = 'Europe/Warsaw'

export function formatTimeRange(start: IsoDateTime, end: IsoDateTime): string {
  const day = new Intl.DateTimeFormat('pl-PL', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' })
  const time = new Intl.DateTimeFormat('pl-PL', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
  return `${day.format(new Date(start))}, ${time.format(new Date(start))}–${time.format(new Date(end))}`
}

export const MODE_LABEL: Record<ContactMode, string> = {
  TEXT_ASYNC: 'Tekstem',
  QUIET: 'Cicho, obok siebie',
  BRIEF_TALK: 'Krótka rozmowa',
  GROUP: 'W grupie',
  NO_CONTACT_HANDOFF: 'Przekazanie bez kontaktu',
}

export const STATUS_LABEL: Record<OpportunityStatus, string> = {
  HYPOTHETICAL: 'Tylko symulacja',
  PROPOSED: 'Czeka na zgody',
  ACCEPTED: 'Przyjęta',
  COMPLETED: 'Zakończona',
  DECLINED: 'Odrzucona',
  CANCELLED: 'Anulowana',
  EXPIRED: 'Wygasła',
}

export const STATUS_TONE: Record<OpportunityStatus, 'neutral' | 'green' | 'blue' | 'amber' | 'error'> = {
  HYPOTHETICAL: 'neutral',
  PROPOSED: 'amber',
  ACCEPTED: 'green',
  COMPLETED: 'blue',
  DECLINED: 'neutral',
  CANCELLED: 'neutral',
  EXPIRED: 'neutral',
}

export function minutes(n: number): string {
  return `${n} min`
}

export function people(n: number): string {
  if (n === 1) return '1 osoba'
  const lastTwo = n % 100
  const last = n % 10
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return `${n} osoby`
  return `${n} osób`
}

/** Biernik z „nowy”: „odblokuje 1 nową osobę / 2 nowe osoby / 5 nowych osób”. */
export function newPeopleAcc(n: number): string {
  if (n === 1) return '1 nową osobę'
  const lastTwo = n % 100
  const last = n % 10
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return `${n} nowe osoby`
  return `${n} nowych osób`
}

/** „1 możliwość / 2 możliwości / 5 możliwości” (dopełniacz i mianownik mnogi mają tę samą formę). */
export function possibilities(n: number): string {
  return n === 1 ? '1 możliwość' : `${n} możliwości`
}
