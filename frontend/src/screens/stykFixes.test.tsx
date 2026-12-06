import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createFixtureApi } from '../api/fixtureApi.ts'
import type { StykApi } from '../api/services.ts'
import { renderApp } from '../test/renderApp.tsx'

describe('Luki P0: przekazanie, koszty, zegar TTL i anulowanie', () => {
  it('Nowa potrzeba wysyła handoverPlaceId oraz estimatedCostGrosz z pola kosztu', async () => {
    const base = createFixtureApi({ delayMs: 0 })
    const createNeed = vi.fn(base.createNeed)
    renderApp('/potrzeba/nowa', { ...base, createNeed }, 'u-julia')

    fireEvent.change(await screen.findByLabelText(/Czego potrzebujesz\?/), { target: { value: 'Kupić baterię AA' } })
    fireEvent.click(screen.getByRole('button', { name: 'zakupy' }))
    fireEvent.change(screen.getByLabelText(/Gdzie przekazać/), { target: { value: 'wydzial' } })
    fireEvent.change(screen.getByLabelText(/Koszt zakupu/), { target: { value: '15,50' } })
    fireEvent.click(screen.getByRole('button', { name: 'Dodaj potrzebę' }))

    await waitFor(() => expect(createNeed).toHaveBeenCalledTimes(1))
    const draft = createNeed.mock.calls[0][1]
    expect(draft.handoverPlaceId).toBe('wydzial')
    expect(draft.estimatedCostGrosz).toBe(1550)
    expect(draft.maxCostGrosz).toBe(1550)
  })

  it('Nowy plan dla presetu zakupy podpowiada limit 30 zł i wysyła maxCostGrosz oraz odbicia', async () => {
    const base = createFixtureApi({ delayMs: 0 })
    const createPlan = vi.fn(base.createPlan)
    renderApp('/plan/nowy?preset=zakupy', { ...base, createPlan }, 'u-tomek')

    const costInput = await screen.findByLabelText(/Limit wydatków przy okazji/)
    expect(costInput).toHaveValue('30')
    fireEvent.click(screen.getByRole('button', { name: /Punkt odbioru paczek/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Opublikuj plan' }))

    await waitFor(() => expect(createPlan).toHaveBeenCalledTimes(1))
    const draft = createPlan.mock.calls[0][1]
    expect(draft.maxCostGrosz).toBe(3000)
    expect(draft.allowedDetourPlaceIds).toContain('paczkomat')
  })

  it('TtlCountdown korzysta z api.now() zamiast gołego zegara przeglądarki', async () => {
    const fixed = new Date(Date.now() + 48 * 3600_000)
    const api: StykApi = { ...createFixtureApi({ delayMs: 0, now: () => fixed }), now: () => fixed }
    renderApp('/radar/plan/together_01', api, 'u-ola')
    expect(await screen.findByText(/Dołączanie zamknięte o/)).toBeInTheDocument()
  })

  it('NeedRadar pokazuje oś czasu Together i pozwala anulować otwartą potrzebę', async () => {
    const base = createFixtureApi({ delayMs: 0 })
    const cancelNeed = vi.fn(base.cancelNeed!)
    renderApp('/radar/potrzeba/pants_01', { ...base, cancelNeed }, 'u-julia')

    expect(await screen.findByRole('list', { name: 'Harmonogram okien czasowych' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Anuluj potrzebę' }))
    await waitFor(() => expect(cancelNeed).toHaveBeenCalledWith('u-julia', 'pants_01', 1))
  })

  it('PlanRadar pozwala gospodarzowi anulować otwarty plan', async () => {
    const base = createFixtureApi({ delayMs: 0 })
    const patchPlan = vi.fn(base.patchPlan!)
    renderApp('/radar/plan/together_01', { ...base, patchPlan }, 'u-ola')

    fireEvent.click(await screen.findByRole('button', { name: 'Anuluj plan' }))
    await waitFor(() => expect(patchPlan).toHaveBeenCalledWith('u-ola', 'together_01', { version: 1, status: 'CANCELLED' }))
  })
})
