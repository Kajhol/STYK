import type {
  Assignment,
  DemoUser,
  FollowUpConsent,
  FollowUpSuggestion,
  Home,
  Need,
  NeedDraft,
  NeedMatches,
  Place,
  Plan,
  PlanDraft,
  PlanMatches,
  Preset,
  Project,
  ProjectDraft,
  ProjectView,
  JoinRequest,
} from './types.ts'

/**
 * Wszystko, czego UI potrzebuje od backendu (docs/FUSION_Concept.md §7). Ekrany znają tylko ten interfejs.
 * Teraz: atrapa na fixtures (createFixtureApi). Po tasku 1.4: implementacja HTTP wg contract/.
 * `userId` to aktywne konto demo; w prawdziwym API wynika z sesji.
 */
export interface StykApi {
  /** Dane syntetyczne (tryb demo): UI pokazuje baner. */
  readonly demo: boolean
  listDemoUsers(): Promise<DemoUser[]>
  /** GET /places */
  listPlaces(): Promise<Place[]>
  /** GET /presets */
  listPresets(): Promise<Preset[]>
  getHome(userId: string): Promise<Home>
  /** POST /plans */
  createPlan(userId: string, draft: PlanDraft): Promise<Plan>
  /** POST /needs */
  createNeed(userId: string, draft: NeedDraft): Promise<Need>
  /** GET /plans/{id}/matches — opcjonalnie inny budżet (podgląd) i wybór potrzeb gospodarza. */
  getPlanMatches(planId: string, opts?: { budgetMinutes?: number; needIds?: string[] }): Promise<PlanMatches>
  /** GET /needs/{id}/matches */
  getNeedMatches(needId: string): Promise<NeedMatches>
  /**
   * POST /fusions — gospodarz wybiera potrzeby (i ewentualnie nowy limit dodatkowego czasu, PATCH /plans);
   * powstają przypisania do akceptacji przez osoby potrzebujące.
   */
  proposeFusion(userId: string, planId: string, needIds: string[], budgetMinutes: number): Promise<Assignment[]>
  listAssignments(userId: string): Promise<Assignment[]>
  getAssignment(id: string): Promise<Assignment>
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
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
