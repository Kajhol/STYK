// Typy domenowe UI wg STYK_FINAL §9 (model danych) i §12 (API).
// Po tasku 1.4 źródłem prawdy będzie contract/; te typy wtedy się do niego dopasuje.

/** ISO 8601 z offsetem, np. "2026-12-06T09:00:00+01:00". Wyświetlanie: Europe/Warsaw. */
export type IsoDateTime = string

export type ContactMode = 'TEXT_ASYNC' | 'QUIET' | 'BRIEF_TALK' | 'GROUP' | 'NO_CONTACT_HANDOFF'

export type OpportunityStatus =
  | 'HYPOTHETICAL'
  | 'PROPOSED'
  | 'ACCEPTED'
  | 'COMPLETED'
  | 'DECLINED'
  | 'CANCELLED'
  | 'EXPIRED'

export type ConsentResponse = 'PENDING' | 'YES' | 'NO' | 'REVOKED'

export type TemplateId = 'T01' | 'T02' | 'T03' | 'T04' | 'T05'

export type IntentKind = 'plan' | 'need' | 'offer'

export type Zone = { id: string; name: string }

export type User = { id: string; displayName: string }

export type Preferences = {
  allowedModes: ContactMode[]
  /** Tryb OFF: brak nowych propozycji kontaktu. */
  contactOff: boolean
  maxExtraMinutes: number
  maxSessionMinutes: number
  maxGroupSize: number
  allowedZones: string[]
  allowNewPeople: boolean
}

export type Me = { user: User; communityName: string; preferences: Preferences }

export type IntentDraft = {
  kind: IntentKind
  text: string
  zoneId?: string
  startAt?: IsoDateTime
  endAt?: IsoDateTime
}

/** Zasób zasugerowany przez parser. Zawsze wymaga potwierdzenia właściciela (§10). */
export type SuggestedResource = {
  id: string
  type: string
  tags: string[]
  reason: string
  confirmationQuestion: string
  extraMinutes: number
  requiresConfirmation: true
}

/** Wynik parsera: interpretacja, nie decyzja o wykonalności (§10). */
export type ParsedIntent = {
  draft: IntentDraft
  normalizedTags: string[]
  potentialResources: SuggestedResource[]
  unknowns: string[]
  suggestedModes: ContactMode[]
  /** true, gdy LLM był niedostępny i użyto reguł. */
  fallback: boolean
}

export type ResourceAnswer = 'YES' | 'NO'

export type ConfirmResourceResult = {
  /** Propozycja, która stała się wykonalna po potwierdzeniu (jeśli silnik ją znalazł). */
  opportunityId: string | null
}

export type Role = {
  userId: string
  displayName: string
  isMe: boolean
  contribution: string
  benefit: string
  mode: ContactMode
  extraMinutes: number
  consent: ConsentResponse
}

export type Opportunity = {
  id: string
  templateId: TemplateId
  title: string
  goal: string
  status: OpportunityStatus
  startAt: IsoDateTime
  endAt: IsoDateTime
  zone: Zone
  roles: Role[]
  /** Dlaczego dopasowano, zdania z silnika (§5.4). */
  explanation: string[]
  /** Warunki spotkania, czego dokładnie oczekuje się od uczestników (§5.3). */
  conditions: string[]
  /** Wersja propozycji; zgoda dotyczy konkretnej wersji (AT11). */
  version: number
}

export type SimulationPatch = { extraMinutes: number; modes?: ContactMode[] }

export type SimulatedOpportunity = {
  key: string
  title: string
  requiredExtraMinutes: number
  participantCount: number
  explanation: string
}

/** Odpowiedź symulatora (§12). Wynik różnicowy, bez zapisu. */
export type SimulationResult = {
  patch: SimulationPatch
  baselineCount: number
  hypotheticalCount: number
  added: SimulatedOpportunity[]
  removed: SimulatedOpportunity[]
  uniqueOtherPeopleCount: number
  alternativeNotCumulative: boolean
}

/** Porównanie „zwykły matcher vs STYK” na tym samym zbiorze potrzeb (§16). */
export type MatcherComparison = {
  totalNeeds: number
  baseline: { covered: number; label: string; description: string }
  styk: { covered: number; label: string; description: string }
  synthetic: boolean
}
