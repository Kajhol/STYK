import * as demo from '../fixtures/demo.ts'
import { ApiError, type StykApi } from './services.ts'
import type {
  Assignment,
  FollowUpConsent,
  FusionWindow,
  JoinInput,
  JoinPreview,
  JoinRequest,
  MatchOption,
  Need,
  Plan,
  PlanMatches,
  Project,
  ProjectView,
  RejectedNeed,
  ScheduleItem,
  WindowCheck,
} from './types.ts'

const MIN = 60_000
const clone = <T,>(value: T): T => structuredClone(value)
const plus = (iso: string, minutes: number) => new Date(new Date(iso).getTime() + minutes * MIN).toISOString()

/**
 * ATRAPA backendu na fixtures (scenariusze demo A i B z §9).
 * Trzyma stan w pamięci (plany, przypisania, zgody), żeby flow dało się przeklikać na kontach demo.
 * Wyniki dopasowań NIE są liczone: to tabele przepisane ze scenariuszy (fixtures/demo.ts).
 * Prawdziwe wyniki da silnik w backend/app/engine (Fusion Engine).
 */
export function createFixtureApi({ delayMs = 250, now = () => new Date() }: { delayMs?: number; now?: () => Date } = {}): StykApi {
  const state = {
    plans: [clone(demo.planB), clone(demo.planCooking)] as Plan[],
    needs: clone([...demo.needsA, ...demo.needsB, demo.needCooking]) as Need[],
    assignments: [] as Assignment[],
    followUp: new Map<string, boolean>(), // `${assignmentId}:${userId}` → opt-in
    projects: clone(demo.projects) as Project[],
    requests: clone(demo.projectRequests) as JoinRequest[],
    seq: 1,
  }
  const userName = (id: string) => demo.users.find((u) => u.id === id)?.displayName ?? id
  /** Widok projektu dla konta: autor widzi zgłoszenia, inni tylko swoje. */
  const projectView = (p: Project, userId: string): ProjectView => ({
    project: p,
    myRequest:
      p.ownerId === userId
        ? null
        : ([...state.requests].reverse().find((r) => r.projectId === p.id && r.userId === userId && r.status !== 'WITHDRAWN') ?? null),
    requests: p.ownerId === userId ? state.requests.filter((r) => r.projectId === p.id && r.status !== 'WITHDRAWN') : [],
  })
  const wait = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(clone(value)), delayMs))
  const fail = (status: number, message: string, code?: string) =>
    new Promise<never>((_, reject) => setTimeout(() => reject(new ApiError(status, message, code)), delayMs))

  const findPlan = (id: string) => state.plans.find((p) => p.id === id) ?? null
  const findNeed = (id: string) => state.needs.find((n) => n.id === id)!
  const isScenarioA = (p: Plan) =>
    p.mode === 'ALONG' && demo.scenarioA.routePlaceIds.every((id) => p.places.some((pl) => pl.id === id))
  const isScenarioB = (p: Plan) => p.mode === 'TOGETHER' && p.actionTag === 'szycie'
  const isCooking = (p: Plan) => p.id === demo.planCooking.id

  // ---- przepisane wyniki scenariuszy ----

  function optionA(plan: Plan, needIds: string[]): MatchOption {
    const needs = needIds.map(findNeed)
    const schedule: ScheduleItem[] = []
    let t = plan.startAt
    demo.scenarioA.routePlaceIds.forEach((placeId, i) => {
      const here = needs.filter((n) => n.servicePlace?.id === placeId)
      const extra = here.reduce((sum, n) => sum + n.serviceMinutes, 0)
      const handovers = placeId === 'wydzial' ? needs : []
      const label =
        [
          ...here.map((n) => `Odbiór dla: ${n.requesterName}`),
          ...handovers.map((n) => `Przekazanie: ${n.requesterName}`),
        ].join(', ') || (i === 0 ? 'Start' : 'Przejście')
      schedule.push({ kind: here.length ? 'EXTRA' : 'BASE', startAt: t, endAt: plus(t, extra), place: demo.place(placeId), label })
      const edge = demo.edges[i]
      t = plus(t, extra + (edge ? edge.minutes : 0))
    })
    const delta = needs.reduce((s, n) => s + n.serviceMinutes, 0)
    return {
      needs,
      deltaMinutes: delta,
      baselineMinutes: demo.scenarioA.baselineMinutes,
      proposedMinutes: demo.scenarioA.baselineMinutes + delta,
      schedule,
      explanation:
        needs.length > 0
          ? 'Wszystkie punkty są już na Twojej trasie; dodatkowy czas to obsługa i przekazania na Wydziale.'
          : 'Brak dodatkowych zadań.',
      estimated: true,
    }
  }

  function optionB(plan: Plan, needIds: string[]): MatchOption {
    const needs = needIds.map(findNeed)
    const base: ScheduleItem = { kind: 'BASE', startAt: plan.startAt, endAt: plan.baseEndAt, place: plan.places[0], label: `${plan.hostName}: ${plan.title}` }
    const windows = demo.scenarioB.windows.filter((w) => needIds.includes(w.needId))
    const schedule: ScheduleItem[] = [
      base,
      ...windows.map((w) => {
        const n = findNeed(w.needId)
        return {
          kind: 'EXTRA' as const,
          startAt: plus(plan.startAt, w.startMin),
          endAt: plus(plan.startAt, w.endMin),
          place: plan.places[0],
          label: `${n.requesterName}: ${n.title.toLowerCase()}`,
          needId: n.id,
        }
      }),
    ]
    const delta = needs.reduce((s, n) => s + n.serviceMinutes, 0)
    return {
      needs,
      deltaMinutes: delta,
      baselineMinutes: 45,
      proposedMinutes: 45 + delta,
      schedule,
      explanation: 'Kolejne osoby po Twojej czynności, jedna po drugiej, bez równoległego użycia maszyny.',
      estimated: true,
    }
  }

  function optionCooking(plan: Plan): MatchOption {
    const n = findNeed(demo.needCooking.id)
    return {
      needs: [n],
      deltaMinutes: n.serviceMinutes,
      baselineMinutes: 45,
      proposedMinutes: 45 + n.serviceMinutes,
      schedule: [
        { kind: 'BASE', startAt: plan.startAt, endAt: plan.baseEndAt, place: plan.places[0], label: `${plan.hostName}: ${plan.title.toLowerCase()}` },
        { kind: 'EXTRA', startAt: plan.startAt, endAt: plus(plan.startAt, n.serviceMinutes), place: plan.places[0], label: `${n.requesterName}: nauka podstaw przy gotowaniu`, needId: n.id },
      ],
      explanation: 'Nauka podczas gotowania, które i tak się odbywa.',
      estimated: true,
    }
  }

  const reservedNeedIds = () =>
    new Set(state.assignments.filter((a) => ['PROPOSED', 'PARTIALLY_ACCEPTED', 'CONFIRMED', 'COMPLETED'].includes(a.status)).map((a) => a.need.id))

  function matches(plan: Plan, budget: number, chosen?: string[]): PlanMatches {
    const taken = reservedNeedIds()
    const empty = { plan, budgetMinutes: budget, best: null, alternatives: [], rejected: [] as RejectedNeed[], searchedCandidates: 0, searchedSubsets: 0 }
    if (isScenarioA(plan)) {
      const ranked = demo.scenarioA.rankedNeedIds.filter((id) => !taken.has(id))
      const fits = ranked.slice(0, Math.floor(budget / 2))
      const bestIds = chosen ? chosen.filter((id) => ranked.includes(id)) : fits
      const overBudget = ranked.filter((id) => !fits.includes(id))
      return {
        ...empty,
        best: bestIds.length ? optionA(plan, bestIds) : null,
        alternatives: budget >= 2 ? ranked.map((id) => optionA(plan, [id])) : [],
        rejected: [
          ...overBudget.map((id) => ({ need: findNeed(id), code: 'OVER_BUDGET' as const, reason: `Przy limicie ${budget} min nie mieści się razem z pozostałymi. Zwiększ limit albo wybierz ją zamiast innej.` })),
          ...demo.scenarioA.rejected.map((r) => ({ need: findNeed(r.needId), code: r.code, reason: r.reason })),
        ],
        searchedCandidates: ranked.length + 1,
        searchedSubsets: 2 ** ranked.length,
      }
    }
    if (isScenarioB(plan)) {
      const open = ['pants_01', 'pocket_01'].filter((id) => !taken.has(id))
      const fits = open.filter((id) => (id === 'pants_01' ? budget >= 10 : budget >= 15))
      const bestIds = chosen ? chosen.filter((id) => open.includes(id)) : fits
      return {
        ...empty,
        best: bestIds.length ? optionB(plan, bestIds) : null,
        alternatives: fits.map((id) => optionB(plan, [id])),
        rejected: open
          .filter((id) => !fits.includes(id))
          .map((id) => {
            const n = findNeed(id)
            const windowEnd = new Date(plus(plan.baseEndAt, budget)).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })
            return id === 'pocket_01'
              ? { need: n, code: 'TIME_WINDOW' as const, reason: `${n.requesterName} jest dostępny od ${new Date(n.earliestAt).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}, a okno kończy się o ${windowEnd}: nie zdąży wykonać czynności.` }
              : { need: n, code: 'OVER_BUDGET' as const, reason: `Potrzebuje ${n.serviceMinutes} min, a limit to ${budget} min.` }
          }),
        searchedCandidates: open.length,
        searchedSubsets: 2 ** open.length,
      }
    }
    if (isCooking(plan) && !taken.has(demo.needCooking.id)) {
      const opt = optionCooking(plan)
      return { ...empty, best: opt, alternatives: [opt], searchedCandidates: 1, searchedSubsets: 2 }
    }
    return empty
  }

  function assignmentFor(id: string) {
    const a = state.assignments.find((x) => x.id === id)
    if (!a) throw new ApiError(404, 'Nie ma takiej fuzji.', 'NOT_FOUND')
    return a
  }
  const isParty = (a: Assignment, userId: string) => a.plan.hostId === userId || a.need.requesterId === userId

  // ---- okienka (atrapa: proste okno po bazowej czynności; prawdziwe okna i koszt liczy silnik) ----

  const ACTIVE_ASG = ['PROPOSED', 'PARTIALLY_ACCEPTED', 'CONFIRMED']
  const confirmedIn = (plan: Plan) => state.assignments.filter((a) => a.plan.id === plan.id && a.status === 'CONFIRMED')
  const freeOf = (plan: Plan) => {
    const confirmed = confirmedIn(plan)
    return {
      freeMinutes: Math.max(0, plan.extraBudgetMinutes - confirmed.reduce((s, a) => s + a.extraMinutes, 0)),
      spotsLeft: Math.max(0, plan.maxRequests - confirmed.length),
      taken: confirmed.map((a) => ({ startAt: a.proposedStartAt, endAt: a.proposedEndAt })),
    }
  }

  /** Okno dla potrzeby w planie: Together po bazowej czynności i po potwierdzonych osobach, Along od startu. */
  function slotFor(plan: Plan, need: Pick<Need, 'serviceMinutes' | 'earliestAt'>): WindowCheck {
    const windowEnd = plus(plan.baseEndAt, plan.extraBudgetMinutes)
    const after = confirmedIn(plan).reduce((t, a) => (a.proposedEndAt > t ? a.proposedEndAt : t), plan.mode === 'TOGETHER' ? plan.baseEndAt : plan.startAt)
    const start = need.earliestAt > after ? need.earliestAt : after
    const end = plus(start, need.serviceMinutes)
    if (new Date(end) > new Date(windowEnd)) {
      return { fits: false, code: 'TIME_WINDOW', reason: `Okno kończy się o ${new Date(windowEnd).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' })}: za mało czasu na ${need.serviceMinutes} min.`, startAt: null, endAt: null, extraMinutes: null, moved: false }
    }
    return { fits: true, code: null, reason: null, startAt: start, endAt: end, extraMinutes: need.serviceMinutes, moved: false }
  }

  function needFromInput(userId: string, plan: Plan, input: JoinInput): Need {
    if ('needId' in input) return findNeed(input.needId)
    const d = input.need
    return {
      id: `need_${state.seq++}`,
      requesterId: userId,
      requesterName: userName(userId),
      title: d.title,
      requiredTags: [d.capabilityTag],
      allowedModes: [plan.mode],
      servicePlace: plan.mode === 'TOGETHER' ? plan.places[0] : demo.place(d.servicePlaceId ?? plan.places[0].id),
      handoverPlace: plan.mode === 'ALONG' ? demo.place(d.handoverPlaceId ?? plan.places[plan.places.length - 1].id) : null,
      earliestAt: d.earliestAt ?? (plan.mode === 'TOGETHER' ? plan.baseEndAt : plan.startAt),
      deadlineAt: plus(plan.baseEndAt, plan.extraBudgetMinutes),
      serviceMinutes: d.serviceMinutes,
      estimatedCostGrosz: d.estimatedCostGrosz ?? 0,
      status: 'OPEN',
      version: 1,
    }
  }

  function previewFor(userId: string, plan: Plan, input: JoinInput): JoinPreview {
    const need = needFromInput(userId, plan, input)
    const check = slotFor(plan, need)
    const option: MatchOption | null = check.fits
      ? {
          needs: [need],
          deltaMinutes: check.extraMinutes ?? 0,
          baselineMinutes: Math.round((new Date(plan.baseEndAt).getTime() - new Date(plan.startAt).getTime()) / MIN),
          proposedMinutes: Math.round((new Date(check.endAt!).getTime() - new Date(plan.startAt).getTime()) / MIN),
          schedule: [
            { kind: 'BASE', startAt: plan.startAt, endAt: plan.baseEndAt, place: plan.places[0], label: `${plan.hostName}: ${plan.title}` },
            { kind: 'EXTRA', startAt: check.startAt!, endAt: check.endAt!, place: need.servicePlace ?? plan.places[0], label: `${need.requesterName}: ${need.title}`, needId: need.id },
          ],
          explanation: 'Kolejne osoby po czynności gospodarza, jedna po drugiej (atrapa).',
          estimated: true,
        }
      : null
    return { ...check, option }
  }

  function windowFor(plan: Plan, userId: string): FusionWindow {
    const mine = state.needs.filter((n) => n.requesterId === userId && n.status === 'OPEN' && n.allowedModes.includes(plan.mode))
    const alternatives = matches(plan, plan.extraBudgetMinutes).alternatives
    return {
      plan,
      ...freeOf(plan),
      suggestions: mine.flatMap((need) => {
        const option = alternatives.find((o) => o.needs.some((n) => n.id === need.id))
        return option ? [{ need, option }] : []
      }),
      myRequest: state.assignments.find((a) => a.plan.id === plan.id && a.need.requesterId === userId && ACTIVE_ASG.includes(a.status)) ?? null,
    }
  }

  return {
    demo: true,
    now: () => now(),

    listDemoUsers: () => wait(demo.users),
    resetDemo: () => {
      state.plans = [clone(demo.planB), clone(demo.planCooking)]
      state.needs = clone([...demo.needsA, ...demo.needsB, demo.needCooking])
      state.assignments = []
      state.followUp.clear()
      state.seq = 1
      return wait(undefined)
    },
    listPlaces: () => wait(demo.places),
    listPresets: () => wait(demo.presets),

    getHome: (userId) =>
      wait({
        myPlans: state.plans.filter((p) => p.hostId === userId && p.status === 'OPEN'),
        myNeeds: state.needs.filter((n) => n.requesterId === userId && (n.status === 'OPEN' || n.status === 'RESERVED')),
        assignmentsToDecide: state.assignments.filter(
          (a) =>
            (a.status === 'PROPOSED' || a.status === 'PARTIALLY_ACCEPTED') &&
            ((a.plan.hostId === userId && a.hostDecision === 'PENDING') || (a.need.requesterId === userId && a.requesterDecision === 'PENDING')),
        ),
      }),

    createPlan: (userId, d) => {
      if (!d.title.trim()) return fail(400, 'Podaj, co robisz.')
      // Te same reguły co POST /api/plans (contract/api.md), żeby tryb fixture nie przepuszczał tego, co odrzuci backend.
      if (!d.capabilityTags.length) return fail(400, 'Wybierz, w czym możesz pomóc.', 'VALIDATION')
      if (d.mode === 'TOGETHER' && !d.baseEndAt) return fail(400, 'Podaj, do której robisz swoje.', 'VALIDATION')
      const user = demo.users.find((u) => u.id === userId)!
      const created = now().toISOString()
      const plan: Plan = {
        id: `plan_${state.seq++}`,
        hostId: userId,
        hostName: user.displayName,
        mode: d.mode,
        actionTag: d.presetId ?? 'inne',
        title: d.title,
        createdAt: created,
        startAt: d.startAt,
        baseEndAt: d.mode === 'TOGETHER' && d.baseEndAt ? d.baseEndAt : plus(d.startAt, d.mode === 'ALONG' ? 18 : 45),
        acceptUntil: new Date(Math.min(new Date(created).getTime() + d.ttlMinutes * MIN, new Date(d.startAt).getTime())).toISOString(),
        extraBudgetMinutes: d.extraBudgetMinutes,
        maxRequests: d.maxRequests,
        maxCostGrosz: d.maxCostGrosz,
        places: d.placeIds.map(demo.place),
        allowedDetourPlaces: d.allowedDetourPlaceIds?.map(demo.place) ?? [],
        capabilities: (demo.presets.find((p) => p.id === d.presetId)?.capabilities ?? []).filter((c) => d.capabilityTags.includes(c.tag)),
        conditions: d.conditions,
        status: 'OPEN',
        version: 1,
      }
      state.plans.push(plan)
      return wait(plan)
    },

    patchPlan: (userId, planId, patch) => {
      const p = findPlan(planId)
      if (!p) return fail(404, 'Nie ma takiego planu.', 'NOT_FOUND')
      if (p.hostId !== userId) return fail(403, 'Ten plan może zmienić tylko jego autor.', 'FORBIDDEN')
      if (p.version !== patch.version) return fail(409, 'Propozycja się zmieniła.', 'VERSION_CONFLICT')
      if (patch.extraBudgetMinutes !== undefined) p.extraBudgetMinutes = patch.extraBudgetMinutes
      if (patch.maxCostGrosz !== undefined) p.maxCostGrosz = patch.maxCostGrosz
      if (patch.allowedDetourPlaceIds !== undefined) p.allowedDetourPlaces = patch.allowedDetourPlaceIds.map(demo.place)
      if (patch.status === 'CANCELLED') p.status = 'CANCELLED'
      p.version += 1
      return wait(p)
    },

    createNeed: (userId, d) => {
      if (!d.title.trim()) return fail(400, 'Opisz, czego potrzebujesz.')
      const user = demo.users.find((u) => u.id === userId)!
      const need: Need = {
        id: `need_${state.seq++}`,
        requesterId: userId,
        requesterName: user.displayName,
        title: d.title,
        requiredTags: d.requiredTags,
        allowedModes: d.allowedModes,
        servicePlace: demo.place(d.placeId),
        handoverPlace: d.handoverPlaceId ? demo.place(d.handoverPlaceId) : null,
        earliestAt: d.earliestAt,
        deadlineAt: d.deadlineAt,
        serviceMinutes: d.serviceMinutes,
        estimatedCostGrosz: d.estimatedCostGrosz ?? d.maxCostGrosz,
        status: 'OPEN',
        version: 1,
      }
      state.needs.push(need)
      return wait(need)
    },

    cancelNeed: (userId, needId, version) => {
      const n = state.needs.find((x) => x.id === needId)
      if (!n) return fail(404, 'Nie ma takiej potrzeby.', 'NOT_FOUND')
      if (n.requesterId !== userId) return fail(403, 'Tę potrzebę zmienia tylko jej autor.', 'FORBIDDEN')
      if (n.version !== version) return fail(409, 'Potrzeba się zmieniła.', 'VERSION_CONFLICT')
      n.status = 'CANCELLED'
      n.version += 1
      return wait(n)
    },

    getPlanMatches: (planId, opts = {}) => {
      const plan = findPlan(planId)
      if (!plan) return fail(404, 'Nie ma takiego planu.')
      return wait(matches(plan, opts.budgetMinutes ?? plan.extraBudgetMinutes, opts.needIds))
    },

    getNeedMatches: (needId) => {
      const need = state.needs.find((n) => n.id === needId)
      if (!need) return fail(404, 'Nie ma takiej potrzeby.')
      const plans = state.plans
        .filter((p) => p.status === 'OPEN' && p.hostId !== need.requesterId)
        .flatMap((p) => {
          const m = matches(p, p.extraBudgetMinutes)
          const option = m.alternatives.find((o) => o.needs.some((n) => n.id === needId))
          return option ? [{ plan: p, option }] : []
        })
      return wait({ need, plans })
    },

    proposeFusion: (userId, planId, needIds, budgetMinutes) => {
      const plan = findPlan(planId)
      if (!plan) return fail(404, 'Nie ma takiego planu.', 'NOT_FOUND')
      if (plan.hostId !== userId) return fail(403, 'Tylko gospodarz planu wybiera potrzeby.', 'FORBIDDEN')
      if (now() > new Date(plan.acceptUntil)) return fail(409, 'Czas na dołączanie do tego planu minął.', 'PLAN_EXPIRED')
      if (budgetMinutes !== plan.extraBudgetMinutes) {
        plan.extraBudgetMinutes = budgetMinutes
        plan.version += 1
      }
      const m = matches(plan, plan.extraBudgetMinutes, needIds)
      if (!m.best || m.best.deltaMinutes > plan.extraBudgetMinutes) return fail(409, 'Ten wybór przekracza Twój limit dodatkowego czasu.', 'OVER_BUDGET')
      const fusionId = `fusion_${state.seq++}`
      const created = needIds.map((nid) => {
        const need = findNeed(nid)
        const slot = m.best!.schedule.find((s) => s.needId === nid) ?? m.best!.schedule.find((s) => s.place.id === need.servicePlace?.id)
        const a: Assignment = {
          id: `asg_${state.seq++}`,
          fusionId,
          plan: clone(plan),
          need: clone(need),
          status: 'PARTIALLY_ACCEPTED',
          hostDecision: 'ACCEPTED',
          requesterDecision: 'PENDING',
          proposedStartAt: slot?.startAt ?? plan.startAt,
          proposedEndAt: slot?.endAt ?? plan.baseEndAt,
          extraMinutes: need.serviceMinutes,
          estimatedCostGrosz: need.estimatedCostGrosz,
          hostConfirmedAt: null,
          requesterConfirmedAt: null,
          version: 1,
        }
        state.assignments.push(a)
        return a
      })
      return wait(created)
    },

    listWindows: (userId, mode) => {
      const t = now()
      const plans = state.plans.filter((p) => p.mode === mode && p.status === 'OPEN')
      return wait({
        windows: plans
          .filter((p) => p.hostId !== userId && t < new Date(p.acceptUntil))
          .map((p) => windowFor(p, userId))
          .sort((a, b) => Number(!a.suggestions.length) - Number(!b.suggestions.length)),
        mine: plans
          .filter((p) => p.hostId === userId)
          .map((p) => {
            const inPlan = state.assignments.filter((a) => a.plan.id === p.id)
            return {
              plan: p,
              ...freeOf(p),
              requests: inPlan
                .filter((a) => (a.status === 'PROPOSED' || a.status === 'PARTIALLY_ACCEPTED') && a.hostDecision === 'PENDING')
                .map((a) => ({ assignment: a, check: { ...slotFor(p, a.need), moved: false } })),
              assignments: inPlan.filter((a) => ['PARTIALLY_ACCEPTED', 'CONFIRMED', 'COMPLETED'].includes(a.status) && a.hostDecision !== 'PENDING'),
            }
          }),
      })
    },

    previewJoin: (userId, ref, input) => {
      const plan = findPlan(ref.id)
      if (!plan) return fail(404, 'Nie ma takiego planu.', 'NOT_FOUND')
      return wait(previewFor(userId, plan, input))
    },

    joinPlan: (userId, ref, input) => {
      const plan = findPlan(ref.id)
      if (!plan) return fail(404, 'Nie ma takiego planu.', 'NOT_FOUND')
      if (plan.hostId === userId) return fail(409, 'To Twój własny plan.', 'OWN_PLAN')
      if (plan.version !== ref.version) return fail(409, 'Plan się zmienił.', 'VERSION_CONFLICT')
      if (now() >= new Date(plan.acceptUntil)) return fail(409, 'Czas na dołączenie minął. Potrzeba wraca do puli.', 'PLAN_EXPIRED')
      const existing = state.assignments.find((a) => a.plan.id === plan.id && a.need.requesterId === userId && ACTIVE_ASG.includes(a.status))
      if (existing) return wait(existing)
      const preview = previewFor(userId, plan, input)
      if (!preview.fits || !preview.option) return fail(409, preview.reason ?? 'Nie mieści się.', 'NOT_FEASIBLE')
      const need = preview.option.needs[0]
      if (!('needId' in input)) state.needs.push(need)
      const a: Assignment = {
        id: `asg_${state.seq++}`,
        fusionId: `fusion_${state.seq++}`,
        plan: clone(plan),
        need: clone(need),
        status: 'PARTIALLY_ACCEPTED',
        hostDecision: 'PENDING',
        requesterDecision: 'ACCEPTED',
        proposedStartAt: preview.startAt!,
        proposedEndAt: preview.endAt!,
        extraMinutes: preview.extraMinutes ?? 0,
        estimatedCostGrosz: need.estimatedCostGrosz,
        hostConfirmedAt: null,
        requesterConfirmedAt: null,
        version: 1,
      }
      state.assignments.push(a)
      return wait(a)
    },

    listAssignments: (userId) => wait(state.assignments.filter((a) => isParty(a, userId))),

    getAssignment: async (id) => wait(assignmentFor(id)),

    decide: async (userId, id, action, version) => {
      const a = assignmentFor(id)
      if (!isParty(a, userId)) return fail(403, 'Ta fuzja Cię nie dotyczy.', 'FORBIDDEN')
      if (a.version !== version) return fail(409, 'Propozycja się zmieniła. Sprawdź nowe warunki.', 'VERSION_CONFLICT')
      const host = a.plan.hostId === userId
      if (action === 'cancel') {
        a.status = 'CANCELLED'
        findNeed(a.need.id).status = 'OPEN'
      } else if (action === 'decline') {
        a.status = 'DECLINED'
        if (host) a.hostDecision = 'DECLINED'
        else a.requesterDecision = 'DECLINED'
      } else {
        // TTL sprawdza serwer na aktualnym czasie (T07); potwierdzonych fuzji nie dotyczy.
        if (now() > new Date(a.plan.acceptUntil)) {
          a.status = 'EXPIRED'
          return fail(409, 'Czas na dołączenie minął. Potrzeba wraca do puli.', 'PLAN_EXPIRED')
        }
        if (host) a.hostDecision = 'ACCEPTED'
        else a.requesterDecision = 'ACCEPTED'
        if (a.hostDecision === 'ACCEPTED' && a.requesterDecision === 'ACCEPTED') {
          const clash = state.assignments.some((x) => x.id !== a.id && x.need.id === a.need.id && x.status === 'CONFIRMED')
          if (clash) return fail(409, 'Ta potrzeba ma już potwierdzoną fuzję.', 'NEED_RESERVED')
          a.status = 'CONFIRMED'
          findNeed(a.need.id).status = 'RESERVED'
        } else {
          a.status = 'PARTIALLY_ACCEPTED'
        }
      }
      a.version += 1
      return wait(a)
    },

    complete: async (userId, id) => {
      const a = assignmentFor(id)
      if (!isParty(a, userId)) return fail(403, 'Ta fuzja Cię nie dotyczy.')
      if (a.status !== 'CONFIRMED') return fail(409, 'Wykonanie można potwierdzić tylko w potwierdzonej fuzji.')
      const stamp = now().toISOString()
      if (a.plan.hostId === userId) a.hostConfirmedAt = stamp
      else a.requesterConfirmedAt = stamp
      if (a.hostConfirmedAt && a.requesterConfirmedAt) {
        a.status = 'COMPLETED'
        findNeed(a.need.id).status = 'COMPLETED'
      }
      a.version += 1
      return wait(a)
    },

    listFollowUpConsents: (userId) =>
      wait(
        state.assignments
          .filter((a) => a.status === 'COMPLETED' && isParty(a, userId))
          .map<FollowUpConsent>((a) => ({
            assignment: a,
            otherName: a.plan.hostId === userId ? a.need.requesterName : a.plan.hostName,
            myOptIn: state.followUp.get(`${a.id}:${userId}`) ?? false,
          })),
      ),

    setFollowUp: async (userId, assignmentId, optIn) => {
      const a = assignmentFor(assignmentId)
      if (!isParty(a, userId) || a.status !== 'COMPLETED') return fail(409, 'Zgoda dotyczy tylko zakończonej fuzji.')
      state.followUp.set(`${a.id}:${userId}`, optIn)
      return wait({ assignment: a, otherName: a.plan.hostId === userId ? a.need.requesterName : a.plan.hostName, myOptIn: optIn })
    },

    listFollowUps: (userId) => {
      const mutual = state.assignments.filter(
        (a) =>
          a.status === 'COMPLETED' &&
          isParty(a, userId) &&
          state.followUp.get(`${a.id}:${a.plan.hostId}`) === true &&
          state.followUp.get(`${a.id}:${a.need.requesterId}`) === true,
      )
      // Atrapa: jedyna przygotowana okazja to gotowanie Julii + potrzeba Oli (scenariusz B, §9).
      const suggestions = mutual.flatMap((a) => {
        const pair = new Set([a.plan.hostId, a.need.requesterId])
        const plan = findPlan(demo.planCooking.id)!
        const need = findNeed(demo.needCooking.id)
        if (!pair.has(plan.hostId) || !pair.has(need.requesterId) || need.status !== 'OPEN') return []
        return [
          {
            fromAssignmentId: a.id,
            otherName: a.plan.hostId === userId ? a.need.requesterName : a.plan.hostName,
            plan,
            need,
            option: optionCooking(plan),
            rolesSwapped: plan.hostId === a.need.requesterId,
            explanation: `Tym razem odwrotnie: ${plan.hostName} pomaga, a ${need.requesterName} o coś prosi.`,
          },
        ]
      })
      return wait(suggestions)
    },

    listProjects: (userId) =>
      wait([...state.projects].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((p) => projectView(p, userId))),

    getProject: (userId, id) => {
      const p = state.projects.find((x) => x.id === id)
      return p ? wait(projectView(p, userId)) : fail(404, 'Nie ma takiego projektu.')
    },

    createProject: (userId, draft) => {
      if (!draft.title.trim()) return fail(422, 'Podaj tytuł projektu.')
      if (draft.lookingFor.length === 0) return fail(422, 'Wpisz przynajmniej jedną umiejętność, której szukasz.')
      const project: Project = {
        id: `proj_${state.seq++}`,
        ownerId: userId,
        ownerName: userName(userId),
        category: draft.category,
        title: draft.title.trim(),
        description: draft.description.trim(),
        lookingFor: draft.lookingFor,
        spots: draft.spots,
        weeklyHours: draft.weeklyHours,
        place: demo.place(draft.placeId),
        members: [],
        status: 'OPEN',
        createdAt: now().toISOString(),
      }
      state.projects.push(project)
      return wait(project)
    },

    requestToJoin: (userId, projectId, message, skills) => {
      const p = state.projects.find((x) => x.id === projectId)
      if (!p) return fail(404, 'Nie ma takiego projektu.')
      if (p.ownerId === userId) return fail(409, 'To Twój projekt.')
      if (p.status !== 'OPEN') return fail(409, 'Autor ma już komplet osób.')
      const active = state.requests.find((r) => r.projectId === projectId && r.userId === userId && (r.status === 'PENDING' || r.status === 'ACCEPTED'))
      if (active) return wait(active) // idempotencja: drugie kliknięcie nie tworzy duplikatu
      const req: JoinRequest = {
        id: `req_${state.seq++}`,
        projectId,
        userId,
        userName: userName(userId),
        message: message.trim(),
        skills,
        status: 'PENDING',
        createdAt: now().toISOString(),
      }
      state.requests.push(req)
      return wait(req)
    },

    withdrawRequest: (userId, requestId) => {
      const r = state.requests.find((x) => x.id === requestId)
      if (!r || r.userId !== userId) return fail(403, 'To zgłoszenie nie należy do Ciebie.')
      if (r.status !== 'PENDING') return fail(409, 'Można wycofać tylko zgłoszenie, które czeka na decyzję.')
      r.status = 'WITHDRAWN'
      return wait(r)
    },

    decideRequest: (userId, requestId, action) => {
      const r = state.requests.find((x) => x.id === requestId)
      const p = r && state.projects.find((x) => x.id === r.projectId)
      if (!r || !p || p.ownerId !== userId) return fail(403, 'O zgłoszeniach decyduje autor projektu.')
      if (r.status !== 'PENDING') return fail(409, 'To zgłoszenie jest już rozpatrzone.')
      if (action === 'accept') {
        if (p.members.length >= p.spots) return fail(409, 'Projekt ma już komplet osób.')
        r.status = 'ACCEPTED'
        p.members.push({ userId: r.userId, name: r.userName })
        if (p.members.length >= p.spots) p.status = 'FULL'
      } else {
        r.status = 'DECLINED'
      }
      return wait(r)
    },
  }
}
