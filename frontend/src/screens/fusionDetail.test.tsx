import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createFixtureApi } from '../api/fixtureApi.ts'
import { ApiError } from '../api/services.ts'
import { renderApp } from '../test/renderApp.tsx'

const switchAccount = (name: string) => {
  const select = screen.getByLabelText('Konto demo') as HTMLSelectElement
  const option = within(select).getByRole('option', { name })
  fireEvent.change(select, { target: { value: (option as HTMLOptionElement).value } })
}

describe('3.5 Szczegóły fuzji i przełącznik kont demo', () => {
  it('przełącznik konta demo jest wyraźnie oznaczony „Konto demo” i „dane fikcyjne”', async () => {
    renderApp('/')
    const select = screen.getByLabelText('Konto demo')
    expect(select).toHaveAccessibleDescription('dane fikcyjne')
    expect(screen.getByText('dane fikcyjne')).toBeInTheDocument()
  })

  it('jednostronna zgoda gospodarza niczego nie rezerwuje; po przełączeniu na potrzebującego obustronna potwierdza, a anulowanie zwalnia', async () => {
    renderApp('/plan/nowy?preset=ksero')
    fireEvent.click(await screen.findByRole('button', { name: 'Opublikuj plan' }))
    await screen.findByText('3 potrzeby')
    fireEvent.click(screen.getByRole('button', { name: 'Zaproponuj fuzję (3 potrzeby)' }))
    await screen.findByText('Propozycja wysłana')

    // Gospodarz (Tomek) otwiera propozycję dla Adama
    fireEvent.click(await screen.findByRole('link', { name: /baterię 9V/ }))
    await screen.findByRole('heading', { level: 1, name: /baterię 9V/ })

    expect(screen.getByText('Czeka na drugą zgodę')).toBeInTheDocument()
    expect(screen.getByText(/Jednostronna zgoda niczego nie rezerwuje/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Anuluj propozycję' })).toBeInTheDocument()

    // Przełączamy na konto postronne (Kasia) — widzi informację i skróty przełączania na strony fuzji
    switchAccount('Kasia')
    expect(await screen.findByText(/Ta fuzja nie dotyczy aktywnego konta demo/)).toBeInTheDocument()

    // Jednym kliknięciem przełączamy na Adama
    fireEvent.click(screen.getByRole('button', { name: 'Przełącz na: Adam' }))
    const acceptBtn = await screen.findByRole('button', { name: 'Akceptuję' })
    fireEvent.click(acceptBtn)

    expect(await screen.findByText('Potwierdzona')).toBeInTheDocument()
    expect(screen.getByText('Potwierdzenie wykonania')).toBeInTheDocument()

    // Anulowanie zwalnia potrzebę
    fireEvent.click(screen.getByRole('button', { name: 'Anuluj fuzję' }))
    expect(await screen.findByText('Anulowana')).toBeInTheDocument()
    expect(screen.getByText(/Potrzeba wraca do puli/)).toBeInTheDocument()
  })

  it('błąd 409 z API (NEED_RESERVED) pokazuje zrozumiały tytuł, treść i przycisk odświeżenia stanu', async () => {
    const base = createFixtureApi({ delayMs: 0 })
    const api = {
      ...base,
      decide: async () => {
        throw new ApiError(409, 'Ta potrzeba ma już potwierdzoną fuzję.', 'NEED_RESERVED')
      },
    }
    const plan = await base.createPlan('u-tomek', {
      mode: 'ALONG',
      presetId: 'ksero',
      title: 'Idę na ksero',
      startAt: new Date(Date.now() + 20 * 60_000).toISOString(),
      placeIds: ['akademik', 'ksero', 'sklep', 'wydzial'],
      capabilityTags: ['odbior'],
      extraBudgetMinutes: 8,
      ttlMinutes: 15,
      maxRequests: 3,
      maxCostGrosz: 0,
      conditions: ['Miejsce publiczne'],
    })
    const [asg] = await base.proposeFusion('u-tomek', plan.id, ['battery_01'], 8)

    renderApp(`/fuzje/${asg.id}`, api, 'u-adam')
    fireEvent.click(await screen.findByRole('button', { name: 'Akceptuję' }))

    expect(await screen.findByText('Potrzeba jest już zarezerwowana')).toBeInTheDocument()
    expect(screen.getByText('Ta potrzeba ma już potwierdzoną fuzję.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Odśwież stan' })).toBeInTheDocument()
  })
})
