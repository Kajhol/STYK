import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createFixtureApi } from '../api/fixtureApi.ts'
import { renderApp } from '../test/renderApp.tsx'

const switchAccount = (name: string) => {
  const select = screen.getByLabelText(/Konto demo/) as HTMLSelectElement
  const option = within(select).getByRole('option', { name })
  fireEvent.change(select, { target: { value: (option as HTMLOptionElement).value } })
}

const card = (heading: string) => screen.getByRole('heading', { level: 3, name: heading }).closest('article') as HTMLElement

describe('Fuzje: dwa ekrany trybów', () => {
  it('przełącznik Razem / Po drodze jest nawigacją z bieżącą stroną', async () => {
    renderApp('/fuzje/razem', createFixtureApi({ delayMs: 0 }), 'u-julia')
    const modes = screen.getByRole('navigation', { name: 'Tryb fuzji' })
    expect(within(modes).getByRole('link', { name: /Razem/ })).toHaveAttribute('aria-current', 'page')
    fireEvent.click(within(modes).getByRole('link', { name: /Po drodze/ }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Ktoś i tak idzie' })).toBeInTheDocument()
    expect(within(modes).getByRole('link', { name: /Po drodze/ })).toHaveAttribute('aria-current', 'page')
  })

  it('/fuzje otwiera tryb, w którym coś czeka na decyzję, a bez tego Razem', async () => {
    renderApp('/fuzje', createFixtureApi({ delayMs: 0 }), 'u-julia')
    expect(await screen.findByRole('heading', { level: 2, name: 'Okienka, do których możesz dołączyć' })).toBeInTheDocument()
  })
})

describe('Fuzje → Razem: dołączanie do okienka (scenariusz B od strony ludzi)', () => {
  it('silnik podsuwa potrzebę Julii; prośba to jej zgoda, Ola przyjmuje i dopiero wtedy jest rezerwacja', async () => {
    renderApp('/fuzje/razem', createFixtureApi({ delayMs: 0 }), 'u-julia')
    await screen.findByRole('heading', { level: 3, name: 'Przerabiam ubrania' })
    const ola = card('Przerabiam ubrania')
    expect(within(ola).getByText('Silnik dopasował Twoją potrzebę')).toBeInTheDocument()
    expect(within(ola).getByText('„Chcę naprawić spodnie”')).toBeInTheDocument()

    fireEvent.click(within(ola).getByRole('button', { name: 'Poproś o dołączenie z potrzebą: Chcę naprawić spodnie' }))
    expect(await within(ola).findByText('Prośba wysłana')).toBeInTheDocument()
    expect(within(ola).getByText('Czeka na zgodę: Ola')).toBeInTheDocument()

    switchAccount('Ola')
    expect(await screen.findByRole('heading', { level: 2, name: 'Twoje okienka' })).toBeInTheDocument()
    const mine = card('Przerabiam ubrania')
    const requests = within(mine).getByRole('region', { name: 'Prośby o dołączenie: Przerabiam ubrania' })
    expect(within(requests).getByText('Mieści się')).toBeInTheDocument()
    fireEvent.click(within(requests).getByRole('button', { name: 'Przyjmij: Julia' }))
    expect(await screen.findByText('Potwierdzone przez obie strony')).toBeInTheDocument()
    expect(await screen.findByText(/Zarezerwowano \+10 min/)).toBeInTheDocument()
  })

  it('„Dołącz” z własnym opisem: żywy podgląd okna, a za długa czynność się nie mieści', async () => {
    renderApp('/fuzje/razem', createFixtureApi({ delayMs: 0 }), 'u-kasia')
    await screen.findByRole('heading', { level: 3, name: 'Przerabiam ubrania' })
    fireEvent.click(screen.getByRole('button', { name: 'Dołącz: Ola, Przerabiam ubrania' }))

    const form = card('Przerabiam ubrania')
    expect(within(form).getByRole('radio', { name: /Maszyna/ })).toBeChecked()
    fireEvent.change(within(form).getByLabelText('Co chcesz zrobić?'), { target: { value: 'Skrócić nogawki' } })
    expect(await within(form).findByText(/Twoje okno/, {}, { timeout: 2000 })).toBeInTheDocument()
    expect(within(form).getByRole('button', { name: 'Poproś o dołączenie' })).toBeEnabled()

    fireEvent.change(within(form).getByLabelText('Ile minut potrzebujesz?'), { target: { value: '30' } })
    expect(await within(form).findByText('Nie zmieści się.', {}, { timeout: 2000 })).toBeInTheDocument()
    expect(within(form).getByRole('button', { name: 'Poproś o dołączenie' })).toBeDisabled()

    fireEvent.change(within(form).getByLabelText('Ile minut potrzebujesz?'), { target: { value: '10' } })
    expect(await within(form).findByText(/Twoje okno/, {}, { timeout: 2000 })).toBeInTheDocument()
    fireEvent.click(within(form).getByRole('button', { name: 'Poproś o dołączenie' }))
    expect(await screen.findByText('Prośba wysłana')).toBeInTheDocument()
  })

  it('pusty opis nie wysyła prośby i mówi, co uzupełnić', async () => {
    renderApp('/fuzje/razem', createFixtureApi({ delayMs: 0 }), 'u-kasia')
    await screen.findByRole('heading', { level: 3, name: 'Przerabiam ubrania' })
    fireEvent.click(screen.getByRole('button', { name: 'Dołącz: Ola, Przerabiam ubrania' }))
    const form = card('Przerabiam ubrania')
    await within(form).findByText(/Twoje okno/, {}, { timeout: 2000 })
    fireEvent.click(within(form).getByRole('button', { name: 'Poproś o dołączenie' }))
    expect(await within(form).findByText('Napisz, co chcesz zrobić.')).toBeInTheDocument()
  })
})
