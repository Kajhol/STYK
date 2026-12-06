import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createFixtureApi } from '../api/fixtureApi.ts'
import { renderApp } from '../test/renderApp.tsx'

const switchAccount = (name: string) => {
  const select = screen.getByLabelText('Konto demo') as HTMLSelectElement
  const option = within(select).getByRole('option', { name })
  fireEvent.change(select, { target: { value: (option as HTMLOptionElement).value } })
}

async function completeScenarioB() {
  const api = createFixtureApi({ delayMs: 0 })
  const [asg] = await api.proposeFusion('u-ola', 'together_01', ['pants_01'], 15)
  const confirmed = await api.decide('u-julia', asg.id, 'accept', asg.version)
  await api.complete('u-julia', confirmed.id)
  await api.complete('u-ola', confirmed.id)
  return api
}

describe('3.6 Kolejna fuzja — Role Switch (T12)', () => {
  it('bez zgody jednej strony nic nie pokazuje i niczego nie zdradza; po obustronnej zgodzie pokazuje Role Switch z linkiem do Radaru, a wycofanie ją chowa', async () => {
    const api = await completeScenarioB()
    renderApp('/powtorka', api, 'u-ola')

    // Stan początkowy: brak zgód, brak sugestii, brak zakazanego słownictwa
    const olaBox = await screen.findByLabelText('Chętnie znowu z: Julia')
    expect(olaBox).not.toBeChecked()
    expect(await screen.findByText('Na razie nic')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/przyjaź|dług|samotn/i)

    // Jednostronna zgoda Oli: nadal brak sugestii
    fireEvent.click(olaBox)
    expect(await screen.findByText(/Zapisane\. .* nie widzi tego wyboru/)).toBeInTheDocument()
    expect(await screen.findByText('Na razie nic')).toBeInTheDocument()

    // Przełączamy na Julię: zgoda Oli nie jest ujawniona
    switchAccount('Julia')
    const juliaBox = await screen.findByLabelText('Chętnie znowu z: Ola')
    expect(juliaBox).not.toBeChecked()
    expect(await screen.findByText('Na razie nic')).toBeInTheDocument()

    // Obustronna zgoda: pojawia się Role Switch (Julia gospodarzem gotowania, Ola potrzebująca)
    fireEvent.click(juliaBox)
    expect(await screen.findByText('Tym razem odwrotnie')).toBeInTheDocument()
    expect(screen.getByText('Tym razem odwrotnie: Julia pomaga, a Ola o coś prosi.')).toBeInTheDocument()
    expect(screen.getByText(/dzieje się dopiero, gdy oboje klikniecie/)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/przyjaź|dług|samotn/i)

    // Link prowadzi prosto do planu Julii w Radarze
    const radarLink = screen.getByRole('link', { name: 'Zobacz w Moich sprawach' })
    expect(radarLink).toHaveAttribute('href', '/radar/plan/together_cook_01')

    // Wycofanie zgody natychmiast ukrywa sugestię
    fireEvent.click(screen.getByLabelText('Chętnie znowu z: Ola'))
    expect(await screen.findByText(/Odznaczone/)).toBeInTheDocument()
    expect(await screen.findByText('Na razie nic')).toBeInTheDocument()
  })
})

describe('Powtórka: adres', () => {
  it('stary adres /kolejna prowadzi na Powtórkę', async () => {
    renderApp('/kolejna')
    expect(await screen.findByRole('heading', { level: 1, name: 'Jeszcze raz' })).toBeInTheDocument()
  })
})
