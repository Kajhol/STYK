import type {
  AppMeta,
  Assignment,
  CampusMapData,
  AuthProviders,
  DemoUser,
  FollowUpConsent,
  FollowUpSuggestion,
  FusionWindows,
  Habit,
  InterestFusion,
  JoinInput,
  JoinPreview,
  Mode,
  Home,
  NearMiss,
  Need,
  NeedDraft,
  NeedMatches,
  NeedSuggestion,
  OfferHints,
  Place,
  PlanExplanation,
  Plan,
  PlanDraft,
  PlanMatches,
  Preset,
  Project,
  ProjectDraft,
  ProjectView,
  JoinRequest,
  Me,
} from './types.ts'

/**
 * Wszystko, czego UI potrzebuje od backendu (docs/FUSION_Concept.md §7). Ekrany znają tylko ten interfejs.
 * Teraz: atrapa na fixtures (createFixtureApi). Po tasku 1.4: implementacja HTTP wg contract/.
 * `userId` to aktywne konto demo; w prawdziwym API wynika z sesji.
 */
export interface StykApi {
  /** Dane syntetyczne z fixtures (true) vs prawdziwe HTTP API (false). */
  readonly demo: boolean
  /** Aktualny czas aplikacji zsynchronizowany z serwerem (albo zegarem testu). */
  now?(): Date
  /** GET /meta — zegar serwera, tryb demo i dostępność LLM. */
  getMeta?(): Promise<AppMeta>
  listDemoUsers(): Promise<DemoUser[]>
  /** POST /demo/reset — przywraca początkowe dane scenariuszy demo A i B. */
  resetDemo?(): Promise<void>
  /** POST /demo/showcase — wczytuje bogaty kampus demo z pełnymi zakładkami. */
  loadShowcaseDemo?(): Promise<void>
  /** POST /demo/clock — przesuwa zegar demo pod pokaz wygaśnięcia TTL. */
  shiftDemoClock?(deltaMinutes: number, reset?: boolean): Promise<{ now: string; offsetMinutes: number }>
  /**
   * Logowanie kontem Polsl (Microsoft). Tylko w HTTP API; atrapa ich nie ma, więc UI pokazuje same konta demo.
   * GET /auth/providers — czy serwer ma skonfigurowane logowanie.
   */
  getAuthProviders?(): Promise<AuthProviders>
  /** GET /me — konto z sesji Polsl albo aktywne konto demo. */
  getMe?(): Promise<Me>
  /** Adres startu logowania (pełna nawigacja przeglądarki, nie fetch): GET /auth/microsoft/login. */
  readonly microsoftLoginUrl?: string
  /** POST /auth/logout */
  logout?(): Promise<void>
  /** GET /places */
  listPlaces(): Promise<Place[]>
  /** GET /map — prawdziwa mapa kampusu (budynki, trasy A*). Tylko HTTP API; bez niej UI rysuje schemat. */
  getCampusMap?(): Promise<CampusMapData>
  /** GET /presets */
  listPresets(): Promise<Preset[]>
  getHome(userId: string): Promise<Home>
  /** POST /plans */
  createPlan(userId: string, draft: PlanDraft): Promise<Plan>
  /** PATCH /plans/{id} — zmiana limitów, dopuszczonych przystanków albo anulowanie planu. */
  patchPlan?(
    userId: string,
    planId: string,
    patch: { version: number; extraBudgetMinutes?: number; maxCostGrosz?: number; allowedDetourPlaceIds?: string[]; status?: 'CANCELLED' },
  ): Promise<Plan>
  /** POST /needs */
  createNeed(userId: string, draft: NeedDraft): Promise<Need>
  /** PATCH /needs/{id} — anulowanie otwartej potrzeby. */
  cancelNeed?(userId: string, needId: string, version: number): Promise<Need>
  /**
   * POST /ai/need-draft — asystent wpisu: szkic potrzeby z luźnego opisu (AI-1).
   * Opcjonalne: atrapa go nie ma, więc UI pokazuje asystenta tylko przy prawdziwym API.
   */
  suggestNeed?(userId: string, text: string): Promise<NeedSuggestion[]>
  /** POST /ai/plan-hints — co jeszcze gospodarz może zaoferować w planie (AI-2). */
  suggestOffers?(userId: string, text: string, presetId: string | undefined, capabilityTags: string[]): Promise<OfferHints>
  /** GET /ai/plans/{id}/explanation — wyjaśnienie wyniku silnika (AI-3); liczby zawsze z silnika. */
  explainPlan?(userId: string, planId: string, budgetMinutes?: number): Promise<PlanExplanation>
  /** GET /ai/plans/{id}/near-misses — tylko dla gospodarza; nigdy nie trafia do dopasowań. */
  listNearMisses?(userId: string, planId: string): Promise<NearMiss[]>
  /** GET /ai/habits — skróty „jak ostatnio” z własnej historii (≥3 podobne wpisy w 7 dni). */
  listHabits?(userId: string): Promise<Habit[]>
  /** GET /ai/interest-fusions — fuzje zainteresowań aktora z jawnej tabeli par; zgoda obu stron jak w każdej fuzji. */
  listInterestFusions?(userId: string): Promise<InterestFusion[]>
  /** GET /plans/{id}/matches — opcjonalnie inny budżet (podgląd) i wybór potrzeb gospodarza. */
  getPlanMatches(planId: string, opts?: { budgetMinutes?: number; needIds?: string[]; userId?: string }): Promise<PlanMatches>
  /** GET /needs/{id}/matches */
  getNeedMatches(needId: string, userId?: string): Promise<NeedMatches>
  /**
   * POST /fusions — gospodarz wybiera potrzeby (i ewentualnie nowy limit dodatkowego czasu, PATCH /plans);
   * powstają przypisania do akceptacji przez osoby potrzebujące.
   */
  proposeFusion(userId: string, planId: string, needIds: string[], budgetMinutes: number): Promise<Assignment[]>
  /** GET /windows?mode= — okienka innych osób do dołączenia i Twoje okienka z prośbami (zakładka Fuzje). */
  listWindows(userId: string, mode: Mode): Promise<FusionWindows>
  /** POST /plans/{id}/join z dry_run — podgląd silnika bez zapisu: okno, koszt dla gospodarza albo powód. */
  previewJoin(userId: string, plan: { id: string; version: number }, input: JoinInput): Promise<JoinPreview>
  /** POST /plans/{id}/join — prośba o dołączenie (Twoja zgoda); gospodarz przyjmuje ją zwykłym accept. */
  joinPlan(userId: string, plan: { id: string; version: number }, input: JoinInput): Promise<Assignment>
  listAssignments(userId: string): Promise<Assignment[]>
  getAssignment(id: string, userId?: string): Promise<Assignment>
  /** POST /assignments/{id}/accept | decline | cancel */
  decide(userId: string, id: string, action: 'accept' | 'decline' | 'cancel', version: number): Promise<Assignment>
  /** POST /assignments/{id}/complete */
  complete(userId: string, id: string): Promise<Assignment>
  /** Prywatne zgody na kolejny kontakt po zakończonych fuzjach. */
  listFollowUpConsents(userId: string): Promise<FollowUpConsent[]>
  /** POST /assignments/{id}/follow-up */
  setFollowUp(userId: string, assignmentId: string, optIn: boolean): Promise<FollowUpConsent>
  /** GET /follow-ups — wyłącznie obustronnie dozwolone, wykonalne sugestie. */
  listFollowUps(userId: string): Promise<FollowUpSuggestion[]>

  /* Projekty (zakładka Projekty). Endpointy do uzgodnienia w contract/ (osobny PR). */
  /** GET /projects */
  listProjects(userId: string): Promise<ProjectView[]>
  /** GET /projects/{id} */
  getProject(userId: string, id: string): Promise<ProjectView>
  /** POST /projects */
  createProject(userId: string, draft: ProjectDraft): Promise<Project>
  /** POST /projects/{id}/requests */
  requestToJoin(userId: string, projectId: string, message: string, skills: string[]): Promise<JoinRequest>
  /** POST /project-requests/{id}/withdraw */
  withdrawRequest(userId: string, requestId: string): Promise<JoinRequest>
  /** POST /project-requests/{id}/accept | decline — tylko autor projektu. */
  decideRequest(userId: string, requestId: string, action: 'accept' | 'decline'): Promise<JoinRequest>
}

export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly details?: Record<string, unknown>
  constructor(status: number, message: string, code?: string, details?: Record<string, unknown>) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}
