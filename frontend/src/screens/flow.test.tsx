import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createFixtureApi } from '../api/fixtureApi.ts'
import { renderApp } from '../test/renderApp.tsx'

const nav = () => within(screen.getByRole('navigation', { name: 'Główna nawigacja' }))

const switchAccount = (name: string) => {
  const select = screen.getByLabelText(/Konto demo/) as HTMLSelectElement
  const option = within(select).getByRole('option', { name })
  fireEvent.change(select, { target: { value: (option as HTMLOptionElement).value } })
}

async function openFusionAs(name: string, needTitle: RegExp) {
  switchAccount(name)
  fireEvent.click(nav().getByRole('link', { name: /Okazje/ }))
  fireEvent.click(await screen.findByRole('link', { name: needTitle }))
  await screen.findByRole('heading', { level: 1, name: needTitle })
}

describe('Start', () => {
  it('Twój dzień: presety jako główne wejście, potrzeba obok, baner demo', async () => {
    renderApp('/')
    expect(screen.getByRole('heading', { level: 1, name: 'Twój dzień' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Co i tak dziś robisz?' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Poproś o coś/ })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Zakupy.*po drodze/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Opisz po swojemu/ })).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('Tryb demo')
  })
})

describe('Scenariusz A: Along, jedna trasa, trzy potrzeby', () => {
  it('plan z presetu Ksero → paczka 3 potrzeb +6 min; limit 4 → 2 potrzeby; zgoda obu stron potwierdza', async () => {
    renderApp('/plan/nowy?preset=ksero')
    fireEvent.click(await screen.findByRole('button', { name: 'Wrzuć plan' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Idę na ksero, potem na wydział' })).toBeInTheDocument()
    expect(await screen.findByText('3 prośby')).toBeInTheDocument()
    expect(screen.getByText('+6 min')).toBeInTheDocument()
    expect(screen.getByText('Poza trasą')).toBeInTheDocument()

    fireEvent.change(screen.getByRole('slider', { name: 'Ile minut możesz dołożyć' }), { target: { value: '4' } })
    expect(await screen.findByText('2 prośby')).toBeInTheDocument()
    expect(screen.getByText('Za dużo minut')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Wyślij propozycję (2 prośby)' }))
    expect(await screen.findByText('Propozycja wysłana')).toBeInTheDocument()

    await openFusionAs('Adam', /baterię 9V/)
    fireEvent.click(screen.getByRole('button', { name: 'Akceptuję' }))
    expect(await screen.findByText(/Obie strony się zgodziły/)).toBeInTheDocument()
  })

  it('lista kroków jest tekstową alternatywą schematu trasy', async () => {
    renderApp('/plan/nowy?preset=ksero')
    fireEvent.click(await screen.findByRole('button', { name: 'Wrzuć plan' }))
    await screen.findByText('3 prośby')
    const stops = screen.getByRole('list', { name: 'Przystanki na trasie' })
    expect(within(stops).getAllByRole('listitem')).toHaveLength(4)
    expect(within(stops).getByText('Ksero przy bibliotece')).toBeInTheDocument()
  })
})

describe('Scenariusz B: Together + Role Switch', () => {
  it('limit 10 wyklucza Adama; po wykonaniu sugestia tylko przy obustronnej zgodzie', async () => {
    renderApp('/radar/plan/together_01', createFixtureApi({ delayMs: 0 }), 'u-ola')
    expect(await screen.findByText('2 prośby')).toBeInTheDocument()

    fireEvent.change(screen.getByRole('slider', { name: 'Ile minut możesz dołożyć' }), { target: { value: '10' } })
    expect(await screen.findByText('1 prośba')).toBeInTheDocument()
    expect(screen.getByText('Nie zgrywa się czasowo')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Wyślij propozycję (1 prośba)' }))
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
    fireEvent.click(nav().getByRole('link', { name: /Jeszcze raz/ }))
    fireEvent.click(await screen.findByLabelText('Chętnie znowu z: Julia'))
    expect(await screen.findByText('Na razie nic')).toBeInTheDocument()

    switchAccount('Julia')
    expect(await screen.findByLabelText('Chętnie znowu z: Ola')).not.toBeChecked()
    fireEvent.click(screen.getByLabelText('Chętnie znowu z: Ola'))
    expect(await screen.findByText('Tym razem odwrotnie')).toBeInTheDocument()
    expect(screen.getByText('Tym razem odwrotnie: Julia pomaga, a Ola o coś prosi.')).toBeInTheDocument()
  })
})

describe('TTL (T07)', () => {
  it('po upływie terminu akceptacja jest odrzucona przez serwer', async () => {
    let clock = new Date()
    const api = createFixtureApi({ delayMs: 0, now: () => clock })
    renderApp('/radar/plan/together_01', api, 'u-ola')
    fireEvent.click(await screen.findByRole('button', { name: 'Wyślij propozycję (2 prośby)' }))
    await screen.findByText('Propozycja wysłana')

    clock = new Date(clock.getTime() + 48 * 3600_000)
    await openFusionAs('Julia', /naprawić spodnie/)
    fireEvent.click(screen.getByRole('button', { name: 'Akceptuję' }))
    expect(await screen.findByText(/Czas na dołączenie minął/)).toBeInTheDocument()
  })
})

describe('Formularz planu', () => {
  it('trasę Along składa się z publicznych punktów; mniej niż 2 punkty to błąd przy polu', async () => {
    renderApp('/plan/nowy?preset=wydzial')
    const remove = await screen.findByRole('button', { name: 'Usuń Wydział, hol z trasy' })
    fireEvent.click(remove)
    fireEvent.click(screen.getByRole('button', { name: 'Wrzuć plan' }))
    expect(await screen.findByText('Trasa potrzebuje co najmniej dwóch punktów.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Dodaj punkt'), { target: { value: 'ksero' } })
    fireEvent.click(screen.getByRole('button', { name: 'Dodaj do trasy' }))
    expect(screen.getByRole('button', { name: 'Przesuń Ksero przy bibliotece wyżej' })).toBeInTheDocument()
  })
})

describe('Potrzeba', () => {
  it('walidacja pustego opisu i czytelny stan oczekiwania zamiast sztucznego dopasowania', async () => {
    renderApp('/potrzeba/nowa', createFixtureApi({ delayMs: 0 }), 'u-kasia')
    fireEvent.click(await screen.findByRole('button', { name: 'Wyślij prośbę' }))
    expect(await screen.findByText('Opisz, czego potrzebujesz.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Koszt zakupu/), { target: { value: 'dużo' } })
    fireEvent.click(screen.getByRole('button', { name: 'Wyślij prośbę' }))
    expect(await screen.findByText('Podaj kwotę od 0 do 300 zł.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Koszt zakupu/), { target: { value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: 'naprawa ubrań' }))
    fireEvent.change(screen.getByLabelText(/Czego potrzebujesz\?/), { target: { value: 'Pożyczyć lutownicę' } })
    fireEvent.click(screen.getByRole('button', { name: 'Wyślij prośbę' }))
    expect(await screen.findByText('Na razie nikt nie pasuje')).toBeInTheDocument()
  })
})

it('nieznany adres pokazuje stronę 404', async () => {
  renderApp('/nie-ma')
  expect(await screen.findByRole('heading', { level: 1, name: 'Nie ma takiej strony' })).toBeInTheDocument()
})
