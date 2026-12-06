import { ApiError, type StykApi } from './services.ts'
import type {
  AppMeta,
  Assignment,
  CampusMapData,
  MapPoint,
  AuthProviders,
  AssignmentStatus,
  Capability,
  Decision,
  DemoUser,
  FollowUpConsent,
  FollowUpSuggestion,
  FusionWindows,
  Habit,
  InterestFusion,
  Home,
  JoinInput,
  JoinPreview,
  JoinRequest,
  Me,
  MatchOption,
  Mode,
  NearMiss,
  Need,
  NeedDraft,
  NeedMatches,
  NeedStatus,
  NeedSuggestion,
  OfferHints,
  PlanExplanation,
  Place,
  Plan,
  PlanDraft,
  PlanMatches,
  PlanStatus,
  Preset,
  PresetId,
  Project,
  ProjectCategory,
  ProjectDraft,
  ProjectView,
  RejectedNeed,
  RejectionCode,
  ScheduleItem,
  SuggestionField,
  SuggestionSource,
  WindowCheck,
} from './types.ts'

// ---------- typy odpowiedzi HTTP wg contract/api.md (snake_case) ----------

type RawNeedVariant = {
  draft: {
    title: string
    required_tags: string[]
    allowed_modes: Mode[]
    service_place_id: string | null
    handover_place_id: string | null
    earliest_at: string
    deadline_at: string
    service_minutes: number
    max_cost_grosz: number
  }
  filled_by: Record<string, 'llm' | 'rules' | 'default'>
  source: SuggestionSource
}
type RawNeedSuggestion = RawNeedVariant & { variants?: RawNeedVariant[] }
const SUGGESTION_FIELD: Record<string, SuggestionField> = {
  title: 'title',
  required_tags: 'requiredTags',
  allowed_modes: 'allowedModes',
  service_place_id: 'placeId',
  earliest_at: 'earliestAt',
  deadline_at: 'deadlineAt',
  service_minutes: 'serviceMinutes',
  max_cost_grosz: 'maxCostGrosz',
}

function mapNeedVariant(data: RawNeedVariant): NeedSuggestion {
  const d = data.draft
  return {
    draft: {
      title: d.title,
      requiredTags: d.required_tags,
      allowedModes: d.allowed_modes,
      placeId: d.service_place_id,
      handoverPlaceId: d.handover_place_id,
      earliestAt: d.earliest_at,
      deadlineAt: d.deadline_at,
      serviceMinutes: d.service_minutes,
      maxCostGrosz: d.max_cost_grosz,
    },
    suggested: Object.entries(data.filled_by)
      .filter(([, by]) => by !== 'default')
      .map(([field]) => SUGGESTION_FIELD[field])
      .filter((field): field is SuggestionField => Boolean(field)),
    source: data.source,
  }
}

/** `affiliation` przy osobie: propozycja do contract/ (tag „zweryfikowany”); dopóki backend go nie zwraca, brak tagu. */
type RawUser = { id: string; display_name: string; affiliation?: 'student' | 'staff' | null }
/* Projekty: snake_case jak reszta API (propozycja do contract/, endpointy do dopisania w backendzie). */
type RawProject = {
  id: string
  owner: RawUser
  category: ProjectCategory
  title: string
  description: string
  looking_for: string[]
  spots: number
  weekly_hours: number
  place_id: string
  members: RawUser[]
  status: Project['status']
  created_at: string
}
type RawJoinRequest = {
  id: string
  project_id: string
  user: RawUser
  message: string
  skills: string[]
  status: JoinRequest['status']
  created_at: string
}
type RawProjectView = { project: RawProject; my_request: RawJoinRequest | null; requests: RawJoinRequest[] }

function mapJoinRequest(r: RawJoinRequest): JoinRequest {
  return {
    id: r.id,
    projectId: r.project_id,
    userId: r.user.id,
    userName: r.user.display_name,
    userAffiliation: r.user.affiliation ?? null,
    message: r.message,
    skills: r.skills,
    status: r.status,
    createdAt: r.created_at,
  }
}
function mapProject(p: RawProject, places: Map<string, Place>): Project {
  return {
    id: p.id,
    ownerId: p.owner.id,
    ownerName: p.owner.display_name,
    ownerAffiliation: p.owner.affiliation ?? null,
    category: p.category,
    title: p.title,
    description: p.description,
    lookingFor: p.looking_for,
    spots: p.spots,
    weeklyHours: p.weekly_hours,
    place: places.get(p.place_id) ?? { id: p.place_id, label: p.place_id, x: 50, y: 50 },
    members: p.members.map((m) => ({ userId: m.id, name: m.display_name })),
    status: p.status,
    createdAt: p.created_at,
  }
}
function mapProjectView(v: RawProjectView, places: Map<string, Place>): ProjectView {
  return {
    project: mapProject(v.project, places),
    myRequest: v.my_request ? mapJoinRequest(v.my_request) : null,
    requests: v.requests.map(mapJoinRequest),
  }
}
type RawPlace = { id: string; label: string; x: number; y: number }
type RawCapability = { tag: string; type: 'TASK' | 'ITEM' | 'SKILL'; label: string; conditions?: string }
type RawPreset = {
  id: PresetId
  label: string
  mode: Mode
  title: string
  tags: string[]
  place_ids: string[]
  capabilities: RawCapability[]
}
type RawPlan = {
  id: string
  host: RawUser
  mode: Mode
  action_tag: string
  title: string
  created_at: string
  start_at: string
  base_end_at: string
  accept_until: string
  extra_budget_minutes: number
  max_requests: number
  max_cost_grosz: number
  place_ids: string[]
  allowed_detour_place_ids?: string[]
  capabilities: RawCapability[]
  conditions: string[]
  status: PlanStatus
  version: number
}
type RawNeed = {
  id: string
  requester: RawUser
  title: string
  required_tags: string[]
  allowed_modes: Mode[]
  service_place_id: string | null
  handover_place_id: string | null
  earliest_at: string
  deadline_at: string
  service_minutes: number
  estimated_cost_grosz: number
  status: NeedStatus
  version: number
}
type RawStep = {
  kind: 'BASE' | 'EXTRA'
  place_id: string
  start_at: string
  end_at: string
  label: string
  need_ids?: string[]
}
type RawOption = {
  needs: RawNeed[]
  baseline_minutes: number
  proposed_minutes: number
  delta_minutes: number
  estimated: true
  steps: RawStep[]
  explanation: string
}
type RawMatches = {
  plan_id: string
  mode: Mode
  extra_budget_minutes: number
  best: RawOption | null
  alternatives: RawOption[]
  rejected: { need: RawNeed; code: RejectionCode; reason: string }[]
  searched: { candidates: number; subsets: number }
}
type RawAssignment = {
  id: string
  fusion_id: string
  plan: RawPlan
  need: RawNeed
  status: AssignmentStatus
  host_decision: Decision
  requester_decision: Decision
  proposed_start_at: string
  proposed_end_at: string
  extra_minutes: number
  estimated_cost_grosz: number
  host_confirmed_at: string | null
  requester_confirmed_at: string | null
  version: number
}
type RawCheck = {
  fits: boolean
  code: RejectionCode | null
  reason: string | null
  start_at: string | null
  end_at: string | null
  extra_minutes: number | null
  moved: boolean
}
type RawSlot = { start_at: string; end_at: string }
type RawWindows = {
  windows: {
    plan: RawPlan
    free_minutes: number
    spots_left: number
    taken: RawSlot[]
    suggestions: { need: RawNeed; option: RawOption }[]
    my_request: RawAssignment | null
  }[]
  mine: {
    plan: RawPlan
    free_minutes: number
    spots_left: number
    taken: RawSlot[]
    requests: { assignment: RawAssignment; check: RawCheck }[]
    assignments: RawAssignment[]
  }[]
}
type RawConsent = {
  completed_assignment_id: string
  other_user: RawUser
  opt_in: boolean
  updated_at: string
}
type RawFollowUp = {
  from_assignment_id: string
  other_user: RawUser
  roles_swapped: boolean
  plan: RawPlan
  need: RawNeed
  option: RawOption
  explanation: string
}
type RawMe = {
  id: string
  display_name: string
  verification: { provider: 'microsoft'; email: string; affiliation: 'student' | 'staff'; verified_at: string } | null
}
type RawError = { error?: { status?: number; code?: string; message?: string; details?: Record<string, unknown> } }

export type HttpApiOptions = {
  /** Bazowy adres API (domyślnie '' — ten sam origin, Vite proxy /api → :8000 lub pojedynczy serwer FastAPI). */
  baseUrl?: string
  /** Zwraca aktualne konto demo dla żądań bez jawnego userId. */
  getActiveUserId?: () => string | undefined
  fetchImpl?: typeof fetch
}

/**
 * Klient HTTP API STYK wg contract/api.md (v0.1).
 * Mapuje snake_case ↔ camelCase w jednym miejscu i przekazuje nagłówek X-Demo-User.
 */
export function createHttpApi({ baseUrl = '', getActiveUserId, fetchImpl = fetch }: HttpApiOptions = {}): StykApi {
  let placesCache: Map<string, Place> | null = null
  let clockOffsetMs = 0

  function syncClock(iso: unknown) {
    if (typeof iso !== 'string') return
    const ms = Date.parse(iso)
    if (!Number.isNaN(ms)) clockOffsetMs = ms - Date.now()
  }

  async function request<T>(path: string, init: RequestInit = {}, userId?: string): Promise<T> {
    const headers = new Headers(init.headers)
    if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
    const actor = userId ?? getActiveUserId?.()
    if (actor) headers.set('X-Demo-User', actor)

    let res: Response
    try {
      res = await fetchImpl(`${baseUrl}${path}`, { ...init, headers })
    } catch {
      throw new ApiError(0, 'Nie udało się połączyć z serwerem STYK. Sprawdź, czy backend działa.', 'NETWORK')
    }

    if (!res.ok) {
      let body: RawError | null = null
      try {
        body = (await res.json()) as RawError
      } catch {
        // brak JSON w odpowiedzi błędu
      }
      const err = body?.error
      throw new ApiError(
        err?.status ?? res.status,
        err?.message ?? `Błąd serwera (${res.status}).`,
        err?.code,
        err?.details,
      )
    }
    return (await res.json()) as T
  }

  async function ensurePlaces(): Promise<Map<string, Place>> {
    if (placesCache) return placesCache
    const data = await request<{ places: RawPlace[] }>('/api/places')
    placesCache = new Map(data.places.map((p) => [p.id, { id: p.id, label: p.label, x: p.x, y: p.y }]))
    return placesCache
  }

  const resolvePlace = (map: Map<string, Place>, id: string): Place =>
    map.get(id) ?? { id, label: id, x: 50, y: 50 }

  const mapCapability = (c: RawCapability): Capability => ({
    tag: c.tag,
    type: c.type,
    label: c.label,
    conditions: c.conditions || undefined,
  })

  const mapPlan = (p: RawPlan, places: Map<string, Place>): Plan => ({
    id: p.id,
    hostId: p.host.id,
    hostName: p.host.display_name,
    hostAffiliation: p.host.affiliation ?? null,
    mode: p.mode,
    actionTag: p.action_tag,
    title: p.title,
    createdAt: p.created_at,
    startAt: p.start_at,
    baseEndAt: p.base_end_at,
    acceptUntil: p.accept_until,
    extraBudgetMinutes: p.extra_budget_minutes,
    maxRequests: p.max_requests,
    maxCostGrosz: p.max_cost_grosz,
    places: p.place_ids.map((id) => resolvePlace(places, id)),
    allowedDetourPlaces: (p.allowed_detour_place_ids ?? []).map((id) => resolvePlace(places, id)),
    capabilities: p.capabilities.map(mapCapability),
    conditions: p.conditions,
    status: p.status,
    version: p.version,
  })

  const mapNeed = (n: RawNeed, places: Map<string, Place>): Need => ({
    id: n.id,
    requesterId: n.requester.id,
    requesterName: n.requester.display_name,
    requesterAffiliation: n.requester.affiliation ?? null,
    title: n.title,
    requiredTags: n.required_tags,
    allowedModes: n.allowed_modes,
    servicePlace: n.service_place_id ? resolvePlace(places, n.service_place_id) : null,
    handoverPlace: n.handover_place_id ? resolvePlace(places, n.handover_place_id) : null,
    earliestAt: n.earliest_at,
    deadlineAt: n.deadline_at,
    serviceMinutes: n.service_minutes,
    estimatedCostGrosz: n.estimated_cost_grosz,
    status: n.status,
    version: n.version,
  })

  const mapStep = (s: RawStep, places: Map<string, Place>): ScheduleItem => ({
    kind: s.kind,
    startAt: s.start_at,
    endAt: s.end_at,
    place: resolvePlace(places, s.place_id),
    label: s.label,
    needId: s.need_ids?.[0],
  })

  const mapOption = (o: RawOption, places: Map<string, Place>): MatchOption => ({
    needs: o.needs.map((n) => mapNeed(n, places)),
    deltaMinutes: o.delta_minutes,
    baselineMinutes: o.baseline_minutes,
    proposedMinutes: o.proposed_minutes,
    schedule: o.steps.map((s) => mapStep(s, places)),
    explanation: o.explanation,
    estimated: true,
  })

  const mapAssignment = (a: RawAssignment, places: Map<string, Place>): Assignment => ({
    id: a.id,
    fusionId: a.fusion_id,
    plan: mapPlan(a.plan, places),
    need: mapNeed(a.need, places),
    status: a.status,
    hostDecision: a.host_decision,
    requesterDecision: a.requester_decision,
    proposedStartAt: a.proposed_start_at,
    proposedEndAt: a.proposed_end_at,
    extraMinutes: a.extra_minutes,
    estimatedCostGrosz: a.estimated_cost_grosz,
    hostConfirmedAt: a.host_confirmed_at,
    requesterConfirmedAt: a.requester_confirmed_at,
    version: a.version,
  })

  const mapCheck = (c: RawCheck): WindowCheck => ({
    fits: c.fits,
    code: c.code,
    reason: c.reason,
    startAt: c.start_at,
    endAt: c.end_at,
    extraMinutes: c.extra_minutes,
    moved: c.moved,
  })

  /** Body prośby o dołączenie: własna potrzeba albo nowa, opisana przy okienku (contract: POST /plans/{id}/join). */
  const joinBody = (plan: { version: number }, input: JoinInput, dryRun: boolean) => {
    if ('needId' in input) return { plan_version: plan.version, need_id: input.needId, dry_run: dryRun }
    const d = input.need
    return {
      plan_version: plan.version,
      dry_run: dryRun,
      need: {
        title: d.title,
        capability_tag: d.capabilityTag,
        service_minutes: d.serviceMinutes,
        ...(d.earliestAt ? { earliest_at: d.earliestAt } : {}),
        ...(d.servicePlaceId ? { service_place_id: d.servicePlaceId } : {}),
        ...(d.handoverPlaceId ? { handover_place_id: d.handoverPlaceId } : {}),
        estimated_cost_grosz: d.estimatedCostGrosz ?? 0,
        max_cost_grosz: d.maxCostGrosz ?? d.estimatedCostGrosz ?? 0,
      },
    }
  }

  return {
    demo: false,

    now: () => new Date(Date.now() + clockOffsetMs),

    async getMeta(): Promise<AppMeta> {
      type RawMeta = { name?: string; version?: string; demo_mode?: boolean; now?: string; timezone?: string; llm_enabled?: boolean }
      const m = await request<RawMeta>('/api/meta')
      syncClock(m.now)
      return {
        name: m.name ?? 'STYK',
        version: m.version ?? '',
        demoMode: typeof m.demo_mode === 'boolean' ? m.demo_mode : true,
        now: typeof m.now === 'string' ? m.now : new Date().toISOString(),
        timezone: m.timezone ?? 'Europe/Warsaw',
        llmEnabled: Boolean(m.llm_enabled),
      }
    },

    async listDemoUsers(): Promise<DemoUser[]> {
      const data = await request<{ users: RawUser[] }>('/api/demo/users')
      return data.users.map((u) => ({ id: u.id, displayName: u.display_name }))
    },

    microsoftLoginUrl: `${baseUrl}/api/auth/microsoft/login`,

    async getAuthProviders(): Promise<AuthProviders> {
      const data = await request<{ microsoft: boolean }>('/api/auth/providers')
      return { microsoft: data.microsoft }
    },

    async getMe(): Promise<Me> {
      const me = await request<RawMe>('/api/me')
      const v = me.verification
      return {
        id: me.id,
        displayName: me.display_name,
        verification: v
          ? { provider: v.provider, email: v.email, affiliation: v.affiliation, verifiedAt: v.verified_at }
          : null,
      }
    },

    async logout(): Promise<void> {
      await request('/api/auth/logout', { method: 'POST' })
    },

    async resetDemo(): Promise<void> {
      placesCache = null
      clockOffsetMs = 0
      const res = await request<{ reset_at?: string }>('/api/demo/reset', { method: 'POST' })
      syncClock(res?.reset_at)
    },
    async loadShowcaseDemo(): Promise<void> {
      placesCache = null
      clockOffsetMs = 0
      const res = await request<{ reset_at?: string }>('/api/demo/showcase', { method: 'POST' })
      syncClock(res?.reset_at)
    },

    async shiftDemoClock(deltaMinutes: number, reset = false): Promise<{ now: string; offsetMinutes: number }> {
      const res = await request<{ now: string; offset_minutes: number }>('/api/demo/clock', {
        method: 'POST',
        body: JSON.stringify({ delta_minutes: deltaMinutes, reset }),
      })
      syncClock(res.now)
      return { now: res.now, offsetMinutes: res.offset_minutes }
    },

    async listPlaces(): Promise<Place[]> {
      const places = await ensurePlaces()
      return Array.from(places.values())
    },

    async getCampusMap(): Promise<CampusMapData> {
      type RawMap = {
        width: number
        height: number
        source?: Record<string, string>
        terrain?: {
          boundary: MapPoint[]
          parks: MapPoint[][]
          pitches: MapPoint[][]
          water_polys: MapPoint[][]
          water_lines: MapPoint[][]
          roads_major: MapPoint[][]
          roads_minor: MapPoint[][]
          street_labels?: { name: string; a: MapPoint; b: MapPoint }[]
        }
        buildings: {
          id: string
          name: string | null
          address?: string | null
          polygon: MapPoint[]
          holes?: MapPoint[][]
          height_m?: number | null
          max_height_m?: number | null
          height_source?: string | null
          parts?: { polygon: MapPoint[]; height_m: number }[]
        }[]
        places: { id: string; label: string; point: MapPoint; building_id?: string | null }[]
        routes: { from_place_id: string; to_place_id: string; travel_minutes: number; path: MapPoint[] }[]
      }
      const m = await request<RawMap>('/api/map')
      const hasHeights = Boolean(m.source?.heights || m.buildings.some((b) => b.height_m != null))
      return {
        width: m.width,
        height: m.height,
        attribution: hasHeights
          ? '© OpenStreetMap contributors (ODbL); wysokości: GUGiK LoD1; obrysy: zespół STYK'
          : '© OpenStreetMap contributors (ODbL); obrysy budynków: zespół STYK',
        terrain: m.terrain
          ? {
              boundary: m.terrain.boundary,
              parks: m.terrain.parks,
              pitches: m.terrain.pitches,
              waterPolys: m.terrain.water_polys,
              waterLines: m.terrain.water_lines,
              roadsMajor: m.terrain.roads_major,
              roadsMinor: m.terrain.roads_minor,
              streetLabels: m.terrain.street_labels ?? [],
            }
          : undefined,
        buildings: m.buildings.map((b) => ({
          id: b.id,
          name: b.name,
          address: b.address ?? null,
          polygon: b.polygon,
          holes: b.holes ?? [],
          heightM: b.height_m ?? null,
          maxHeightM: b.max_height_m ?? null,
          heightSource: b.height_source ?? null,
          parts: b.parts?.map((pt) => ({ polygon: pt.polygon, heightM: pt.height_m })) ?? [],
        })),
        places: m.places.map((p) => ({ id: p.id, label: p.label, point: p.point, buildingId: p.building_id ?? null })),
        routes: m.routes.map((r) => ({ from: r.from_place_id, to: r.to_place_id, minutes: r.travel_minutes, path: r.path })),
      }
    },

    async listPresets(): Promise<Preset[]> {
      const data = await request<{ presets: RawPreset[] }>('/api/presets')
      return data.presets.map((p) => ({
        id: p.id,
        label: p.label,
        mode: p.mode,
        title: p.title,
        tags: p.tags,
        placeIds: p.place_ids,
        capabilities: p.capabilities.map(mapCapability),
      }))
    },

    async getHome(userId: string): Promise<Home> {
      const [places, data] = await Promise.all([
        ensurePlaces(),
        request<{ plans: RawPlan[]; needs: RawNeed[]; assignments_to_decide: RawAssignment[] }>('/api/me/home', {}, userId),
      ])
      return {
        myPlans: data.plans.map((p) => mapPlan(p, places)),
        myNeeds: data.needs.map((n) => mapNeed(n, places)),
        assignmentsToDecide: data.assignments_to_decide.map((a) => mapAssignment(a, places)),
      }
    },

    async createPlan(userId: string, d: PlanDraft): Promise<Plan> {
      const [places, data] = await Promise.all([
        ensurePlaces(),
        request<{ plan: RawPlan }>(
          '/api/plans',
          {
            method: 'POST',
            body: JSON.stringify({
              mode: d.mode,
              preset_id: d.presetId,
              title: d.title,
              start_at: d.startAt,
              base_end_at: d.mode === 'TOGETHER' ? d.baseEndAt : undefined,
              place_ids: d.placeIds,
              ...(d.allowedDetourPlaceIds?.length ? { allowed_detour_place_ids: d.allowedDetourPlaceIds } : {}),
              capability_tags: d.capabilityTags,
              extra_budget_minutes: d.extraBudgetMinutes,
              ttl_minutes: d.ttlMinutes,
              max_requests: d.maxRequests,
              max_cost_grosz: d.maxCostGrosz,
              conditions: d.conditions,
            }),
          },
          userId,
        ),
      ])
      return mapPlan(data.plan, places)
    },

    async patchPlan(userId, planId, patch): Promise<Plan> {
      const body: Record<string, unknown> = { version: patch.version }
      if (patch.extraBudgetMinutes !== undefined) body.extra_budget_minutes = patch.extraBudgetMinutes
      if (patch.maxCostGrosz !== undefined) body.max_cost_grosz = patch.maxCostGrosz
      if (patch.allowedDetourPlaceIds !== undefined) body.allowed_detour_place_ids = patch.allowedDetourPlaceIds
      if (patch.status !== undefined) body.status = patch.status
      const [places, data] = await Promise.all([
        ensurePlaces(),
        request<{ plan: RawPlan }>(`/api/plans/${encodeURIComponent(planId)}`, { method: 'PATCH', body: JSON.stringify(body) }, userId),
      ])
      return mapPlan(data.plan, places)
    },

    async createNeed(userId: string, d: NeedDraft): Promise<Need> {
      const [places, data] = await Promise.all([
        ensurePlaces(),
        request<{ need: RawNeed }>(
          '/api/needs',
          {
            method: 'POST',
            body: JSON.stringify({
              title: d.title,
              required_tags: d.requiredTags,
              allowed_modes: d.allowedModes,
              service_place_id: d.placeId,
              handover_place_id: d.handoverPlaceId ?? null,
              earliest_at: d.earliestAt,
              deadline_at: d.deadlineAt,
              service_minutes: d.serviceMinutes,
              quantity: 1,
              estimated_cost_grosz: d.estimatedCostGrosz ?? d.maxCostGrosz,
              max_cost_grosz: d.maxCostGrosz,
            }),
          },
          userId,
        ),
      ])
      return mapNeed(data.need, places)
    },

    async cancelNeed(userId: string, needId: string, version: number): Promise<Need> {
      const [places, data] = await Promise.all([
        ensurePlaces(),
        request<{ need: RawNeed }>(
          `/api/needs/${encodeURIComponent(needId)}`,
          { method: 'PATCH', body: JSON.stringify({ version, status: 'CANCELLED' }) },
          userId,
        ),
      ])
      return mapNeed(data.need, places)
    },

    async suggestNeed(userId: string, text: string): Promise<NeedSuggestion[]> {
      const data = await request<RawNeedSuggestion>('/api/ai/need-draft', { method: 'POST', body: JSON.stringify({ text }) }, userId)
      return (data.variants ?? [data]).map(mapNeedVariant)
    },

    async suggestOffers(userId: string, text: string, presetId: string | undefined, capabilityTags: string[]): Promise<OfferHints> {
      const data = await request<{ hints: (RawCapability & { reason: string })[]; source: SuggestionSource }>(
        '/api/ai/plan-hints',
        { method: 'POST', body: JSON.stringify({ text, preset_id: presetId, capability_tags: capabilityTags }) },
        userId,
      )
      return { hints: data.hints.map((h) => ({ ...mapCapability(h), reason: h.reason })), source: data.source }
    },

    async explainPlan(userId: string, planId: string, budgetMinutes?: number): Promise<PlanExplanation> {
      const q = budgetMinutes === undefined ? '' : `?extra_budget_minutes=${budgetMinutes}`
      const data = await request<{ text: string; source: 'llm' | 'engine' }>(`/api/ai/plans/${encodeURIComponent(planId)}/explanation${q}`, {}, userId)
      return { text: data.text, source: data.source }
    },

    async listHabits(userId: string): Promise<Habit[]> {
      type RawHabit = { kind: 'need' | 'plan'; count: number; need: RawNeed | null; plan: { title: string; action_tag: string; preset_id: string | null } | null }
      const [data, places] = await Promise.all([request<{ habits: RawHabit[] }>('/api/ai/habits', {}, userId), ensurePlaces()])
      return data.habits.flatMap<Habit>((h) => {
        if (h.kind === 'need' && h.need) return [{ kind: 'need', count: h.count, need: mapNeed(h.need, places) }]
        if (h.kind === 'plan' && h.plan) {
          return [{ kind: 'plan', count: h.count, plan: { title: h.plan.title, actionTag: h.plan.action_tag, presetId: h.plan.preset_id } }]
        }
        return []
      })
    },

    async listInterestFusions(userId: string): Promise<InterestFusion[]> {
      type RawInterestFusion = { title: string; reason: string; interests: [string, string]; role: 'host' | 'guest'; plan: RawPlan; need: RawNeed }
      const [data, places] = await Promise.all([
        request<{ interest_fusions: RawInterestFusion[] }>('/api/ai/interest-fusions', {}, userId),
        ensurePlaces(),
      ])
      return data.interest_fusions.map((f) => ({
        title: f.title,
        reason: f.reason,
        interests: f.interests,
        role: f.role,
        plan: mapPlan(f.plan, places),
        need: mapNeed(f.need, places),
      }))
    },

    async listNearMisses(userId: string, planId: string): Promise<NearMiss[]> {
      const [data, places] = await Promise.all([
        request<{ near_misses: { need: RawNeed; missing_tags: string[]; similar_tags: string[]; reasons: string[] }[] }>(
          `/api/ai/plans/${encodeURIComponent(planId)}/near-misses`,
          {},
          userId,
        ),
        ensurePlaces(),
      ])
      return data.near_misses.map((n) => ({
        need: mapNeed(n.need, places),
        missingTags: n.missing_tags,
        similarTags: n.similar_tags,
        reasons: n.reasons,
      }))
    },

    async getPlanMatches(
      planId: string,
      opts: { budgetMinutes?: number; needIds?: string[]; userId?: string } = {},
    ): Promise<PlanMatches> {
      const params = new URLSearchParams()
      if (opts.budgetMinutes !== undefined) params.set('extra_budget_minutes', String(opts.budgetMinutes))
      if (opts.needIds !== undefined) params.set('need_ids', opts.needIds.join(','))
      const qs = params.toString() ? `?${params.toString()}` : ''

      const [places, planRes, matchRes] = await Promise.all([
        ensurePlaces(),
        request<{ plan: RawPlan }>(`/api/plans/${encodeURIComponent(planId)}`, {}, opts.userId),
        request<RawMatches>(`/api/plans/${encodeURIComponent(planId)}/matches${qs}`, {}, opts.userId),
      ])

      return {
        plan: mapPlan(planRes.plan, places),
        budgetMinutes: matchRes.extra_budget_minutes,
        best: matchRes.best ? mapOption(matchRes.best, places) : null,
        alternatives: matchRes.alternatives.map((o) => mapOption(o, places)),
        rejected: matchRes.rejected.map<RejectedNeed>((r) => ({
          need: mapNeed(r.need, places),
          code: r.code,
          reason: r.reason,
        })),
        searchedCandidates: matchRes.searched.candidates,
        searchedSubsets: matchRes.searched.subsets,
      }
    },

    async getNeedMatches(needId: string, userId?: string): Promise<NeedMatches> {
      const [places, data] = await Promise.all([
        ensurePlaces(),
        request<{ need: RawNeed; plans: { plan: RawPlan; option: RawOption }[] }>(
          `/api/needs/${encodeURIComponent(needId)}/matches`,
          {},
          userId,
        ),
      ])
      return {
        need: mapNeed(data.need, places),
        plans: data.plans.map((entry) => ({
          plan: mapPlan(entry.plan, places),
          option: mapOption(entry.option, places),
        })),
      }
    },

    async proposeFusion(userId: string, planId: string, needIds: string[], budgetMinutes: number): Promise<Assignment[]> {
      const [places, planRes] = await Promise.all([
        ensurePlaces(),
        request<{ plan: RawPlan }>(`/api/plans/${encodeURIComponent(planId)}`, {}, userId),
      ])
      const data = await request<{ assignments: RawAssignment[] }>(
        '/api/fusions',
        {
          method: 'POST',
          body: JSON.stringify({
            plan_id: planId,
            plan_version: planRes.plan.version,
            need_ids: needIds,
            extra_budget_minutes: budgetMinutes,
          }),
        },
        userId,
      )
      return data.assignments.map((a) => mapAssignment(a, places))
    },

    async listWindows(userId: string, mode: Mode): Promise<FusionWindows> {
      const [places, data] = await Promise.all([
        ensurePlaces(),
        request<RawWindows>(`/api/windows?mode=${mode}`, {}, userId),
      ])
      const slot = (t: RawSlot) => ({ startAt: t.start_at, endAt: t.end_at })
      return {
        windows: data.windows.map((w) => ({
          plan: mapPlan(w.plan, places),
          freeMinutes: w.free_minutes,
          spotsLeft: w.spots_left,
          taken: w.taken.map(slot),
          suggestions: w.suggestions.map((x) => ({ need: mapNeed(x.need, places), option: mapOption(x.option, places) })),
          myRequest: w.my_request ? mapAssignment(w.my_request, places) : null,
        })),
        mine: data.mine.map((w) => ({
          plan: mapPlan(w.plan, places),
          freeMinutes: w.free_minutes,
          spotsLeft: w.spots_left,
          taken: w.taken.map(slot),
          requests: w.requests.map((r) => ({ assignment: mapAssignment(r.assignment, places), check: mapCheck(r.check) })),
          assignments: w.assignments.map((a) => mapAssignment(a, places)),
        })),
      }
    },

    async previewJoin(userId: string, plan: { id: string; version: number }, input: JoinInput): Promise<JoinPreview> {
      const [places, data] = await Promise.all([
        ensurePlaces(),
        request<{ preview: RawCheck & { option: RawOption | null } }>(
          `/api/plans/${encodeURIComponent(plan.id)}/join`,
          { method: 'POST', body: JSON.stringify(joinBody(plan, input, true)) },
          userId,
        ),
      ])
      return { ...mapCheck(data.preview), option: data.preview.option ? mapOption(data.preview.option, places) : null }
    },

    async joinPlan(userId: string, plan: { id: string; version: number }, input: JoinInput): Promise<Assignment> {
      const [places, data] = await Promise.all([
        ensurePlaces(),
        request<{ assignment: RawAssignment }>(
          `/api/plans/${encodeURIComponent(plan.id)}/join`,
          { method: 'POST', body: JSON.stringify(joinBody(plan, input, false)) },
          userId,
        ),
      ])
      return mapAssignment(data.assignment, places)
    },

    async listAssignments(userId: string): Promise<Assignment[]> {
      const [places, data] = await Promise.all([
        ensurePlaces(),
        request<{ assignments: RawAssignment[] }>('/api/assignments', {}, userId),
      ])
      return data.assignments.map((a) => mapAssignment(a, places))
    },

    async getAssignment(id: string, userId?: string): Promise<Assignment> {
      const [places, data] = await Promise.all([
        ensurePlaces(),
        request<{ assignment: RawAssignment }>(`/api/assignments/${encodeURIComponent(id)}`, {}, userId),
      ])
      return mapAssignment(data.assignment, places)
    },

    async decide(userId: string, id: string, action: 'accept' | 'decline' | 'cancel', version: number): Promise<Assignment> {
      const [places, data] = await Promise.all([
        ensurePlaces(),
        request<{ assignment: RawAssignment }>(
          `/api/assignments/${encodeURIComponent(id)}/${action}`,
          {
            method: 'POST',
            body: JSON.stringify({ version }),
          },
          userId,
        ),
      ])
      return mapAssignment(data.assignment, places)
    },

    async complete(userId: string, id: string): Promise<Assignment> {
      const [places, data] = await Promise.all([
        ensurePlaces(),
        request<{ assignment: RawAssignment }>(`/api/assignments/${encodeURIComponent(id)}/complete`, { method: 'POST' }, userId),
      ])
      return mapAssignment(data.assignment, places)
    },

    async listFollowUpConsents(userId: string): Promise<FollowUpConsent[]> {
      const [places, consentsRes, assignmentsRes] = await Promise.all([
        ensurePlaces(),
        request<{ consents: RawConsent[] }>('/api/follow-ups/consents', {}, userId),
        request<{ assignments: RawAssignment[] }>('/api/assignments', {}, userId),
      ])
      const byId = new Map(assignmentsRes.assignments.map((a) => [a.id, mapAssignment(a, places)]))
      const consentByAsg = new Map(consentsRes.consents.map((c) => [c.completed_assignment_id, c]))
      const completed = Array.from(byId.values()).filter((a) => a.status === 'COMPLETED')
      return completed.map((a) => {
        const c = consentByAsg.get(a.id)
        const otherName = c?.other_user.display_name ?? (a.plan.hostId === userId ? a.need.requesterName : a.plan.hostName)
        return { assignment: a, otherName, myOptIn: c?.opt_in ?? false }
      })
    },

    async setFollowUp(userId: string, assignmentId: string, optIn: boolean): Promise<FollowUpConsent> {
      const [places, consentRes, asgRes] = await Promise.all([
        ensurePlaces(),
        request<{ consent: RawConsent }>(
          `/api/assignments/${encodeURIComponent(assignmentId)}/follow-up`,
          { method: 'POST', body: JSON.stringify({ opt_in: optIn }) },
          userId,
        ),
        request<{ assignment: RawAssignment }>(`/api/assignments/${encodeURIComponent(assignmentId)}`, {}, userId),
      ])
      return {
        assignment: mapAssignment(asgRes.assignment, places),
        otherName: consentRes.consent.other_user.display_name,
        myOptIn: consentRes.consent.opt_in,
      }
    },

    async listFollowUps(userId: string): Promise<FollowUpSuggestion[]> {
      const [places, data] = await Promise.all([
        ensurePlaces(),
        request<{ suggestions: RawFollowUp[] }>('/api/follow-ups', {}, userId),
      ])
      return data.suggestions.map((s) => ({
        fromAssignmentId: s.from_assignment_id,
        otherName: s.other_user.display_name,
        plan: mapPlan(s.plan, places),
        need: mapNeed(s.need, places),
        option: mapOption(s.option, places),
        rolesSwapped: s.roles_swapped,
        explanation: s.explanation,
      }))
    },

    /* Projekty (P1, §3.4) — endpointy HTTP do uzgodnienia w contract/ osobnym PR */
    async listProjects(userId: string): Promise<ProjectView[]> {
      const [places, data] = await Promise.all([ensurePlaces(), request<{ projects: RawProjectView[] }>('/api/projects', {}, userId)])
      return data.projects.map((v) => mapProjectView(v, places))
    },

    async getProject(userId: string, id: string): Promise<ProjectView> {
      const [places, data] = await Promise.all([
        ensurePlaces(),
        request<{ project: RawProjectView }>(`/api/projects/${encodeURIComponent(id)}`, {}, userId),
      ])
      return mapProjectView(data.project, places)
    },

    async createProject(userId: string, draft: ProjectDraft): Promise<Project> {
      const [places, data] = await Promise.all([
        ensurePlaces(),
        request<{ project: RawProject }>(
          '/api/projects',
          {
            method: 'POST',
            body: JSON.stringify({
              category: draft.category,
              title: draft.title,
              description: draft.description,
              looking_for: draft.lookingFor,
              spots: draft.spots,
              weekly_hours: draft.weeklyHours,
              place_id: draft.placeId,
            }),
          },
          userId,
        ),
      ])
      return mapProject(data.project, places)
    },

    async requestToJoin(userId: string, projectId: string, message: string, skills: string[]): Promise<JoinRequest> {
      const data = await request<{ request: RawJoinRequest }>(
        `/api/projects/${encodeURIComponent(projectId)}/requests`,
        { method: 'POST', body: JSON.stringify({ message, skills }) },
        userId,
      )
      return mapJoinRequest(data.request)
    },

    async withdrawRequest(userId: string, requestId: string): Promise<JoinRequest> {
      const data = await request<{ request: RawJoinRequest }>(
        `/api/project-requests/${encodeURIComponent(requestId)}/withdraw`,
        { method: 'POST' },
        userId,
      )
      return mapJoinRequest(data.request)
    },

    async decideRequest(userId: string, requestId: string, action: 'accept' | 'decline'): Promise<JoinRequest> {
      const data = await request<{ request: RawJoinRequest }>(
        `/api/project-requests/${encodeURIComponent(requestId)}/${action}`,
        { method: 'POST' },
        userId,
      )
      return mapJoinRequest(data.request)
    },
  }
}
