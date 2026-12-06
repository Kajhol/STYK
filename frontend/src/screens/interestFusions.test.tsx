import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createFixtureApi } from '../api/fixtureApi.ts'
import type { InterestFusion } from '../api/types.ts'
import { renderApp } from '../test/renderApp.tsx'

describe('Fuzje zainteresowań na Starcie', () => {
  it('pokazuje półkę z nazwą pary, a kafel gospodarza prowadzi do jego planu w Radarze', async () => {
    const base = createFixtureApi({ delayMs: 0 })
    const home = await base.getHome('u-ola')
    const plan = home.myPlans[0]
    const need = { ...(await base.getHome('u-julia')).myNeeds[0], requesterName: 'Julia' }
    const fusion: InterestFusion = {
      title: 'Fotografia w naturze',
      reason: 'Ktoś i tak idzie fotografować w plener, a Ty chcesz wyjść na dwór: idziecie razem.',
      interests: ['fotografia', 'outdoor'],
      role: 'host',
      plan,
      need,
    }
    renderApp('/', { ...base, listInterestFusions: async () => [fusion] }, 'u-ola')

    const shelf = (await screen.findByRole('heading', { name: /Fuzje zainteresowań/ })).closest('section')!
    const tile = within(shelf).getByRole('link', { name: /Fotografia w naturze/ })
    expect(tile).toHaveAttribute('href', `/radar/plan/${plan.id}`)
    expect(tile).toHaveTextContent('Julia')
  })

  it('bez endpointu (atrapa) półki nie ma', async () => {
    renderApp('/', createFixtureApi({ delayMs: 0 }), 'u-ola')
    await screen.findByRole('heading', { name: /Co i tak dziś robisz/ })
    expect(screen.queryByRole('heading', { name: /Fuzje zainteresowań/ })).not.toBeInTheDocument()
  })
})
