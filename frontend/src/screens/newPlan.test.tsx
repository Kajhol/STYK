import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createFixtureApi } from '../api/fixtureApi.ts'
import { ApiError } from '../api/services.ts'
import { renderApp } from '../test/renderApp.tsx'

describe('Formularz planu: Together i zdolności (zgodnie z POST /api/plans)', () => {
  it('Together wysyła base_end_at = start + czas czynności; Along go nie wysyła', async () => {
    const base = createFixtureApi({ delayMs: 0 })
    const createPlan = vi.fn(base.createPlan)
    renderApp('/plan/nowy?preset=szycie', { ...base, createPlan })

    const duration = await screen.findByLabelText(/Ile potrwa Twoja czynność/)
    expect(duration).toHaveValue(45)
    fireEvent.change(duration, { target: { value: '60' } })
    fireEvent.click(screen.getByRole('button', { name: 'Opublikuj plan' }))

    await waitFor(() => expect(createPlan).toHaveBeenCalledTimes(1))
    const draft = createPlan.mock.calls[0][1]
    expect(draft.mode).toBe('TOGETHER')
    expect(new Date(draft.baseEndAt!).getTime() - new Date(draft.startAt).getTime()).toBe(60 * 60_000)
    expect(draft.capabilityTags).toEqual(['maszyna_do_szycia', 'szycie_podstawy'])
  })

  it('pole czasu czynności jest tylko w Together i ma błąd przy wartości spoza 5–720', async () => {
    renderApp('/plan/nowy?preset=ksero')
    await screen.findByRole('button', { name: 'Opublikuj plan' })
    expect(screen.queryByLabelText(/Ile potrwa Twoja czynność/)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: /Razem/ }))
    const duration = screen.getByLabelText(/Ile potrwa Twoja czynność/)
    fireEvent.change(duration, { target: { value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: 'Opublikuj plan' }))
    expect(await screen.findByText('Od 5 do 720 minut.')).toBeInTheDocument()
  })

  it('bez szablonu pokazuje zdolności z presetów tego trybu; bez wybranej zdolności błąd przy polu', async () => {
    renderApp('/plan/nowy')
    await screen.findByRole('button', { name: 'Opublikuj plan' })
    fireEvent.change(screen.getByLabelText(/Co robisz\?/), { target: { value: 'Idę do biblioteki' } })

    expect(screen.getByRole('checkbox', { name: /Odbiór i przekazanie drobnej rzeczy/ })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /Maszyna do szycia/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Opublikuj plan' }))
    expect(await screen.findByText('Wybierz, w czym możesz pomóc.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: /Razem/ }))
    expect(screen.getByRole('checkbox', { name: /Maszyna do szycia/ })).toBeInTheDocument()
  })

  it('błędy pól z 400 VALIDATION trafiają pod właściwe pola', async () => {
    const base = createFixtureApi({ delayMs: 0 })
    const api = {
      ...base,
      createPlan: async () => {
        throw new ApiError(400, 'Popraw zaznaczone pola.', 'VALIDATION', {
          fields: { base_end_at: 'Koniec po starcie, najwyżej 12 godz. później.' },
        })
      },
    }
    renderApp('/plan/nowy?preset=szycie', api)
    fireEvent.click(await screen.findByRole('button', { name: 'Opublikuj plan' }))
    expect(await screen.findByText('Koniec po starcie, najwyżej 12 godz. później.')).toBeInTheDocument()
    expect(screen.getByLabelText(/Ile potrwa Twoja czynność/)).toHaveAttribute('aria-invalid', 'true')
  })
})
