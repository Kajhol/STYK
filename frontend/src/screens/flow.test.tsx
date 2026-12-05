import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createFixtureApi } from '../api/fixtureApi.ts'
import { renderApp } from '../test/renderApp.tsx'

const nav = () => within(screen.getByRole('navigation', { name: 'Główna nawigacja' }))

const switchAccount = (name: string) => {
  const select = screen.getByLabelText('Konto demo') as HTMLSelectElement
  const option = within(select).getByRole('option', { name })
  fireEvent.change(select, { target: { value: (option as HTMLOptionElement).value } })
}

async function openFusionAs(name: string, needTitle: RegExp) {
  switchAccount(name)
  fireEvent.click(nav().getByRole('link', { name: /Fuzje/ }))
  fireEvent.click(await screen.findByRole('link', { name: needTitle }))
  await screen.findByRole('heading', { level: 1, name: needTitle })
}

describe('Start', () => {
  it('pokazuje dwa wezwania, presety i baner demo', async () => {
    renderApp('/')
    expect(screen.getByRole('heading', { level: 1, name: 'Co dziś łączymy?' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Co i tak robisz\?/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Czego potrzebujesz\?/ })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Ksero/ })).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('Tryb demo')
  })
})

describe('Scenariusz A: Along, jedna trasa, trzy potrzeby', () => {
  it('plan z presetu Ksero → paczka 3 potrzeb +6 min; limit 4 → 2 potrzeby; zgoda obu stron potwierdza', async () => {
    renderApp('/plan/nowy?preset=ksero')
    fireEvent.click(await screen.findByRole('button', { name: 'Opublikuj plan' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Idę na ksero, potem na wydział' })).toBeInTheDocument()
    expect(await screen.findByText('3 potrzeby')).toBeInTheDocument()
    expect(screen.getByText('+6 min')).toBeInTheDocument()
    expect(screen.getByText('Punkt spoza planu')).toBeInTheDocument()

    fireEvent.change(screen.getByRole('slider', { name: 'Limit dodatkowego czasu' }), { target: { value: '4' } })
    expect(await screen.findByText('2 potrzeby')).toBeInTheDocument()
    expect(screen.getByText('Ponad limit czasu')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Zaproponuj fuzję (2 potrzeby)' }))
    expect(await screen.findByText('Propozycja wysłana')).toBeInTheDocument()

    await openFusionAs('Adam', /baterię 9V/)
    fireEvent.click(screen.getByRole('button', { name: 'Akceptuję' }))
    expect(await screen.findByText(/Obie strony się zgodziły/)).toBeInTheDocument()
  })

  it('lista kroków jest tekstową alternatywą schematu trasy', async () => {
    renderApp('/plan/nowy?preset=ksero')
    fireEvent.click(await screen.findByRole('button', { name: 'Opublikuj plan' }))
    await screen.findByText('3 potrzeby')
    expect(screen.getByRole('img', { name: /Schemat trasy/ })).toBeInTheDocument()
    const steps = document.querySelector('ol.steps')!
    expect(within(steps as HTMLElement).getAllByRole('listitem')).toHaveLength(4)
  })
})

describe('Scenariusz B: Together + Role Switch', () => {
  it('limit 10 wyklucza Adama; po wykonaniu sugestia tylko przy obustronnej zgodzie', async () => {
    renderApp('/radar/plan/together_01', createFixtureApi({ delayMs: 0 }), 'u-ola')
    expect(await screen.findByText('2 potrzeby')).toBeInTheDocument()

    fireEvent.change(screen.getByRole('slider', { name: 'Limit dodatkowego czasu' }), { target: { value: '10' } })
    expect(await screen.findByText('1 potrzeba')).toBeInTheDocument()
    expect(screen.getByText('Nie mieści się w czasie')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Zaproponuj fuzję (1 potrzeba)' }))
    await screen.findByText('Propozycja wysłana')

    await openFusionAs('Julia', /naprawić spodnie/)
    fireEvent.click(screen.getByRole('button', { name: 'Akceptuję' }))
    await screen.findByText(/Obie strony się zgodziły/)
    fireEvent.click(screen.getByRole('button', { name: 'Potwierdzam wykonanie' }))
    await screen.findByText(/Czekamy na potwierdzenie drugiej strony/)

    await openFusionAs('Ola', /naprawić spodnie/)
    fireEvent.click(screen.getByRole('button', { name: 'Potwierdzam wykonanie' }))
    await screen.findByText('Obie strony potwierdziły wykonanie.')

    // T12: jednostronna zgoda nie daje sugestii i nie jest ujawniana
    fireEvent.click(nav().getByRole('link', { name: /Kolejna/ }))
    fireEvent.click(await screen.findByLabelText('Chętnie spotkam się ponownie z: Julia'))
    expect(await screen.findByText('Na razie brak sugestii')).toBeInTheDocument()

    switchAccount('Julia')
    expect(await screen.findByLabelText('Chętnie spotkam się ponownie z: Ola')).not.toBeChecked()
    fireEvent.click(screen.getByLabelText('Chętnie spotkam się ponownie z: Ola'))
    expect(await screen.findByText('Role Switch')).toBeInTheDocument()
    expect(screen.getByText('Teraz Julia jest gospodarzem, a Ola zgłasza potrzebę.')).toBeInTheDocument()
  })
})

describe('TTL (T07)', () => {
  it('po upływie terminu akceptacja jest odrzucona przez serwer', async () => {
    let clock = new Date()
    const api = createFixtureApi({ delayMs: 0, now: () => clock })
    renderApp('/radar/plan/together_01', api, 'u-ola')
    fireEvent.click(await screen.findByRole('button', { name: 'Zaproponuj fuzję (2 potrzeby)' }))
    await screen.findByText('Propozycja wysłana')

    clock = new Date(clock.getTime() + 48 * 3600_000)
    await openFusionAs('Julia', /naprawić spodnie/)
    fireEvent.click(screen.getByRole('button', { name: 'Akceptuję' }))
    expect(await screen.findByText(/Czas na dołączenie minął/)).toBeInTheDocument()
  })
})

describe('Potrzeba', () => {
  it('walidacja pustego opisu i czytelny stan oczekiwania zamiast sztucznego dopasowania', async () => {
    renderApp('/potrzeba/nowa', createFixtureApi({ delayMs: 0 }), 'u-kasia')
    fireEvent.click(await screen.findByRole('button', { name: 'Dodaj potrzebę' }))
    expect(await screen.findByText('Opisz, czego potrzebujesz.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Czego potrzebujesz\?/), { target: { value: 'Pożyczyć lutownicę' } })
    fireEvent.click(screen.getByRole('button', { name: 'Dodaj potrzebę' }))
    expect(await screen.findByText('Czekamy na pasujący plan')).toBeInTheDocument()
  })
})

it('nieznany adres pokazuje stronę 404', async () => {
  renderApp('/nie-ma')
  expect(await screen.findByRole('heading', { level: 1, name: 'Nie ma takiej strony' })).toBeInTheDocument()
})
