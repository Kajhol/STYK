import type {
  ConfirmResourceResult,
  ConsentResponse,
  IntentDraft,
  MatcherComparison,
  Me,
  Opportunity,
  ParsedIntent,
  Preferences,
  ResourceAnswer,
  SimulationPatch,
  SimulationResult,
} from './types.ts'

/**
 * Wszystko, czego UI potrzebuje od backendu. Ekrany znają tylko ten interfejs.
 * Teraz: implementacja na fixtures (fixtureApi). Po tasku 1.4: implementacja HTTP wg contract/.
 */
export interface StykApi {
  /** Czy dane są syntetyczne (tryb demo); UI pokazuje wtedy baner. */
  readonly demo: boolean
  getMe(): Promise<Me>
  updatePreferences(patch: Partial<Preferences>): Promise<Preferences>
  /** POST /api/intents — zapis + sugestie parsera. */
  parseIntent(draft: IntentDraft): Promise<ParsedIntent>
  /** PATCH /api/resources/:id — potwierdzenie lub odrzucenie własnego zasobu. */
  answerResource(resourceId: string, answer: ResourceAnswer): Promise<ConfirmResourceResult>
  /** GET /api/opportunities */
  listOpportunities(): Promise<Opportunity[]>
  /** GET /api/opportunities/:id */
  getOpportunity(id: string): Promise<Opportunity>
  /** POST /api/opportunities/:id/consent */
  consent(id: string, response: Exclude<ConsentResponse, 'PENDING'>, version: number): Promise<Opportunity>
  /** POST /api/simulate — read-only. */
  simulate(patch: SimulationPatch): Promise<SimulationResult>
  /** Dane do porównania matcherów (WOW 3). */
  getComparison(): Promise<MatcherComparison>
}

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
