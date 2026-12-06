import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/renderApp.tsx'

async function publishKsero() {
  renderApp('/plan/nowy?preset=ksero')
  fireEvent.click(await screen.findByRole('button', { name: 'Wrzuć plan' }))
  await screen.findByRole('heading', { level: 1, name: 'Idę na ksero, potem na wydział' })
}

describe('Fusion Radar (3.3)', () => {
  it('karta paczki: liczba potrzeb, delta, czas łączny, koniec; Kasia w „Dlaczego nie”', async () => {
    await publishKsero()
    const facts = await screen.findByText('Prośby')
    const dl = facts.closest('dl') as HTMLElement
    expect(within(dl).getByText('3 prośby')).toBeInTheDocument()
    expect(within(dl).getByText(/24 min/)).toBeInTheDocument()
    expect(within(dl).getByText('+8 min')).toBeInTheDocument()
    expect(screen.getByText('+6 min')).toBeInTheDocument()
    const why = screen.getByRole('heading', { name: 'Tych się nie da, bo…' }).closest('article') as HTMLElement
    expect(within(why).getByText('Poza trasą')).toBeInTheDocument()
    expect(within(why).getByText(/Punkt poza Twoją trasą/)).toBeInTheDocument()
  })

  it('suwak 8 → 4 → 8: paczka 3 → 2 → 3 potrzeby, wartość podana tekstem, podgląd bez zapisu', async () => {
    await publishKsero()
    const slider = screen.getByRole('slider', { name: 'Ile minut możesz dołożyć' })
    expect(slider).toHaveAttribute('aria-valuetext', '8 minut')
    fireEvent.change(slider, { target: { value: '4' } })
    expect(await screen.findByText('2 prośby')).toBeInTheDocument()
    expect(screen.getByText('+4 min', { selector: 'output' })).toBeInTheDocument()
    expect(screen.getByText(/Tylko podgląd, w planie masz 8 min/)).toBeInTheDocument()
    fireEvent.change(slider, { target: { value: '8' } })
    expect(await screen.findByText('3 prośby')).toBeInTheDocument()
  })

  it('pojedyncze opcje i ręczny wybór gospodarza; przekroczenie limitu blokuje propozycję', async () => {
    await publishKsero()
    const alts = screen.getByRole('heading', { name: 'Albo pojedynczo' }).closest('article') as HTMLElement
    expect(within(alts).getAllByRole('listitem')).toHaveLength(3)
    fireEvent.change(screen.getByRole('slider', { name: 'Ile minut możesz dołożyć' }), { target: { value: '4' } })
    await screen.findByText('2 prośby')
    fireEvent.click(screen.getByLabelText(/Julia: Odebrać mój gotowy/))
    expect(await screen.findByText(/To się nie mieści w Twoim zapasie \(4 min\)/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Wyślij propozycję/ })).toBeDisabled()
  })
})
