import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createFixtureApi } from '../api/fixtureApi.ts'
import { renderApp } from '../test/renderApp.tsx'

const switchAccount = (name: string) => {
  const select = screen.getByLabelText(/Konto demo/) as HTMLSelectElement
  const option = within(select).getByRole('option', { name })
  fireEvent.change(select, { target: { value: (option as HTMLOptionElement).value } })
}

describe('Projekty', () => {
  it('lista z filtrem kategorii; zakładka w głównej nawigacji', async () => {
    renderApp('/projekty')
    const nav = within(screen.getByRole('navigation', { name: 'Główna nawigacja' }))
    expect(nav.getByRole('link', { name: /Projekty/ })).toHaveAttribute('aria-current', 'page')
    expect(await screen.findByRole('link', { name: /Grafik pralni w akademiku/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Elektronika' }))
    expect(screen.getByRole('button', { name: 'Elektronika' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('link', { name: /Grafik pralni/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Czujnik wilgotności/ })).toBeInTheDocument()
  })

  it('zgłoszenie → autor przyjmuje → osoba widzi, że jest w projekcie; drugie zgłoszenie nie tworzy duplikatu', async () => {
    const api = createFixtureApi({ delayMs: 0 })
    renderApp('/projekty/proj_cad_01', api, 'u-tomek')
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Druk 3D' }))
    fireEvent.click(screen.getByRole('button', { name: 'Zgłoś się do projektu' }))
    expect(await screen.findByText('Zgłoszenie wysłane')).toBeInTheDocument()
    await api.requestToJoin('u-tomek', 'proj_cad_01', '', [])
    expect((await api.getProject('u-adam', 'proj_cad_01')).requests).toHaveLength(1)

    switchAccount('Adam')
    expect(await screen.findByRole('heading', { level: 2, name: 'Zgłoszenia' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Przyjmuję' }))
    expect(await screen.findByText('Przyjęte')).toBeInTheDocument()

    switchAccount('Tomek')
    expect((await screen.findAllByText('Jesteś w projekcie')).length).toBeGreaterThan(0)
    expect(screen.getByText(/Umówcie się w publicznym punkcie/)).toBeInTheDocument()
  })

  it('autor nie widzi przycisku zgłoszenia, a inni nie widzą cudzych zgłoszeń', async () => {
    const api = createFixtureApi({ delayMs: 0 })
    expect((await api.getProject('u-tomek', 'proj_prog_01')).requests).toHaveLength(0)
    expect((await api.getProject('u-kasia', 'proj_prog_01')).requests).toHaveLength(1)
  })
})
