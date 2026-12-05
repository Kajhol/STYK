import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import assignmentConfirmed from '../../../contract/fixtures/assignment-confirmed.json'
import demoReset from '../../../contract/fixtures/demo-reset.json'
import demoUsersFixture from '../../../contract/fixtures/demo-users.json'
import errorsFixture from '../../../contract/fixtures/errors.json'
import followUpsMutual from '../../../contract/fixtures/follow-ups-mutual.json'
import fusionCreated from '../../../contract/fixtures/fusion-created.json'
import matchesAlong from '../../../contract/fixtures/matches-along_01-budget8.json'
import placesFixture from '../../../contract/fixtures/places.json'
import planAlong from '../../../contract/fixtures/plan-along_01.json'
import presetsFixture from '../../../contract/fixtures/presets.json'
import { renderApp } from '../test/renderApp.tsx'
import { createHttpApi } from './httpApi.ts'
import { ApiError } from './services.ts'

function mockResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('3.8 Klient HTTP API (contract/fixtures)', () => {
  it('mapuje places, demo/users, presets, matches Along, fusions, accept i follow-ups z prawdziwych fixtures kontraktu', async () => {
    const calls: { url: string; method: string; user: string | null; body?: string }[] = []

    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      const headers = new Headers(init?.headers)
      calls.push({ url, method, user: headers.get('X-Demo-User'), body: init?.body ? String(init.body) : undefined })

      if (url === '/api/places') return mockResponse(placesFixture)
      if (url === '/api/demo/users') return mockResponse(demoUsersFixture)
      if (url === '/api/presets') return mockResponse(presetsFixture)
      if (url === '/api/plans/along_01') return mockResponse(planAlong)
      if (url === '/api/plans/along_01/matches?extra_budget_minutes=8') return mockResponse(matchesAlong)
      if (url === '/api/fusions' && method === 'POST') return mockResponse(fusionCreated, 201)
      if (url === '/api/assignments/asg_01/accept' && method === 'POST') return mockResponse(assignmentConfirmed)
      if (url === '/api/follow-ups') return mockResponse(followUpsMutual)
      if (url === '/api/demo/reset' && method === 'POST') return mockResponse(demoReset)
      return mockResponse({ error: { status: 404, code: 'NOT_FOUND', message: 'Brak zasobu' } }, 404)
    })

    const api = createHttpApi({ getActiveUserId: () => 'u_tomek', fetchImpl: fetchImpl as unknown as typeof fetch })
    expect(api.demo).toBe(false)

    const demoUsers = await api.listDemoUsers()
    expect(demoUsers).toHaveLength(6)
    expect(demoUsers[0]).toEqual({ id: 'u_tomek', displayName: 'Tomek' })

    const loadedPresets = await api.listPresets()
    expect(loadedPresets.map((p) => p.id)).toContain('ksero')

    const m = await api.getPlanMatches('along_01', { budgetMinutes: 8, userId: 'u_tomek' })
    expect(m.plan.hostName).toBe('Tomek')
    expect(m.plan.places.map((p) => p.id)).toEqual(planAlong.plan.place_ids) // kolejność z mapy kampusu
    expect(m.best?.deltaMinutes).toBe(6)
    expect(m.best?.proposedMinutes).toBe(matchesAlong.best.proposed_minutes) // z mapy kampusu: 8 + 6
    expect(m.best?.needs).toHaveLength(3)
    expect(m.best?.schedule[0].place.label).toBe(placesFixture.places.find((p) => p.id === 'akademik')?.label)
    expect(m.rejected[0].code).toBe('PLACE_NOT_ALLOWED')
    expect(m.searchedCandidates).toBe(3)
    expect(m.searchedSubsets).toBe(7)

    const created = await api.proposeFusion('u_tomek', 'along_01', ['battery_01'], 8)
    expect(created).toHaveLength(1)
    expect(created[0].status).toBe('PARTIALLY_ACCEPTED')
    const fusionCall = calls.find((c) => c.url === '/api/fusions')!
    expect(fusionCall.user).toBe('u_tomek')
    expect(JSON.parse(fusionCall.body!)).toEqual({
      plan_id: 'along_01',
      plan_version: 1,
      need_ids: ['battery_01'],
      extra_budget_minutes: 8,
    })

    const accepted = await api.decide('u_julia', 'asg_01', 'accept', 1)
    expect(accepted.status).toBe('CONFIRMED')
    expect(accepted.hostDecision).toBe('ACCEPTED')
    expect(accepted.requesterDecision).toBe('ACCEPTED')

    const followUps = await api.listFollowUps('u_ola')
    expect(followUps).toHaveLength(1)
    expect(followUps[0].rolesSwapped).toBe(true)
    expect(followUps[0].plan.hostName).toBe('Julia')

    await api.resetDemo!()
    expect(calls.some((c) => c.url === '/api/demo/reset' && c.method === 'POST')).toBe(true)
  })

  it('POST /api/plans: Together wysyła base_end_at, Along nie (koniec trasy liczy serwer)', async () => {
    const bodies: Record<string, unknown>[] = []
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === '/api/places') return mockResponse(placesFixture)
      bodies.push(JSON.parse(String(init?.body)))
      return mockResponse(planAlong, 201)
    })
    const api = createHttpApi({ fetchImpl: fetchImpl as unknown as typeof fetch })
    const draft = {
      title: 'Szyję',
      startAt: '2026-12-06T18:00:00+01:00',
      placeIds: ['pracownia'],
      capabilityTags: ['maszyna_do_szycia'],
      extraBudgetMinutes: 15,
      ttlMinutes: 15,
      maxRequests: 2,
      maxCostGrosz: 0,
      conditions: [],
    }
    await api.createPlan('u_ola', { ...draft, mode: 'TOGETHER', baseEndAt: '2026-12-06T18:45:00+01:00' })
    await api.createPlan('u_tomek', { ...draft, mode: 'ALONG', baseEndAt: '2026-12-06T18:45:00+01:00' })
    expect(bodies[0].base_end_at).toBe('2026-12-06T18:45:00+01:00')
    expect(bodies[1]).not.toHaveProperty('base_end_at')
  })

  it('parsuje błędy kontraktu (409 PLAN_EXPIRED) jako ApiError z kodem i komunikatem', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url === '/api/places') return mockResponse(placesFixture)
      return mockResponse(errorsFixture.ttl_expired_409, 409)
    })

    const api = createHttpApi({ fetchImpl: fetchImpl as unknown as typeof fetch })
    await expect(api.decide('u_julia', 'asg_01', 'accept', 1)).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 409 &&
        err.code === 'PLAN_EXPIRED' &&
        err.message.includes('Czas na dołączenie minął'),
    )
  })

  it('Ustawienia pozwalają zresetować dane demo, a AppShell dopasowuje format ID kont (u-tomek → u_tomek)', async () => {
    const resetMock = vi.fn(async () => {})
    const api = createHttpApi({
      fetchImpl: vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url === '/api/demo/users') return mockResponse(demoUsersFixture)
        if (url === '/api/demo/reset') {
          await resetMock()
          return mockResponse(demoReset)
        }
        return mockResponse(placesFixture)
      }) as unknown as typeof fetch,
    })

    renderApp('/ustawienia', api, 'u-tomek')
    expect(await screen.findByText(/HTTP API \(prawdziwy silnik STYK\)/)).toBeInTheDocument()

    // Sprawdź automatyczne dopasowanie stanu sesji u-tomek → u_tomek z /api/demo/users (po przemontowaniu Outlet)
    const select = screen.getByLabelText('Konto demo') as HTMLSelectElement
    await waitFor(() => expect(select).toHaveAttribute('data-user-id', 'u_tomek'))
    expect(select.value).toBe('u_tomek')

    fireEvent.click(screen.getByRole('button', { name: 'Resetuj dane demo' }))
    expect(await screen.findByText(/Przywrócono początkowe dane demo/)).toBeInTheDocument()
    expect(resetMock).toHaveBeenCalledTimes(1)
  })
})
