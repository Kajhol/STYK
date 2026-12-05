import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createFixtureApi } from '../../api/fixtureApi.ts'
import { renderApp } from '../../test/renderApp.tsx'

describe('3.4 Schemat kampusu (Along) i oś czasu (Together)', () => {
  it('Along (scenariusz A): schemat CampusMap z przełącznikiem bazowa vs fuzja, lista przystanków i punkt spoza planu', async () => {
    renderApp('/plan/nowy?preset=ksero')
    fireEvent.click(await screen.findByRole('button', { name: 'Opublikuj plan' }))
    await screen.findByText('3 potrzeby')

    expect(screen.getByText(/Schemat trasy \(z fuzją\): bez fuzji 18 min, z fuzją 24 min/)).toBeInTheDocument()
    expect(screen.getByText(/Schemat kampusu \(punkty publiczne\), nie mapa\. Czasy są szacunkowe\./)).toBeInTheDocument()

    // Przełącznik porównania trasy (P1): bazowa vs z fuzją
    const baseBtn = screen.getByRole('button', { name: /Tylko bazowa \(18 min\)/ })
    const fusionBtn = screen.getByRole('button', { name: /Z fuzją \(24 min, \+6 min\)/ })
    expect(fusionBtn).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(baseBtn)
    expect(baseBtn).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/Schemat trasy \(tylko bazowa\):/)).toBeInTheDocument()
    fireEvent.click(fusionBtn)
    expect(fusionBtn).toHaveAttribute('aria-pressed', 'true')

    // Lista przystanków jako alternatywa dostępna z klawiatury
    const list = screen.getByRole('list', { name: 'Przystanki na trasie' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(4)
    expect(items[0]).toHaveAttribute('tabindex', '0')
    expect(within(list).getByText(/Przejście ok\. 5 min → Ksero przy bibliotece/)).toBeInTheDocument()
    expect(within(list).getByText(/Przejście ok\. 6 min → Sklep elektroniczny/)).toBeInTheDocument()
    expect(within(list).getByText(/Przejście ok\. 7 min → Wydział, hol/)).toBeInTheDocument()

    // Punkt odrzucony spoza planu jest też opisany tekstowo
    expect(screen.getByText(/Poza trasą \(niedozwolone w planie\): Punkt odbioru paczek/)).toBeInTheDocument()
  })

  it('Together (scenariusz B): oś czasu z czynnością bazową i oknami Julii i Adama oraz listą kroków', async () => {
    renderApp('/radar/plan/together_01', createFixtureApi({ delayMs: 0 }), 'u-ola')
    await screen.findByText('2 potrzeby')

    expect(screen.getByRole('img', { name: /Oś czasu od/ })).toBeInTheDocument()
    expect(screen.getByText(/Oś czasu \(sekwencyjnie, punkt publiczny\), czasy szacunkowe/)).toBeInTheDocument()

    const list = screen.getByRole('list', { name: 'Harmonogram okien czasowych' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(within(list).getByText('45 min')).toBeInTheDocument()
    expect(within(list).getByText('+10 min')).toBeInTheDocument()
    expect(within(list).getByText('+5 min')).toBeInTheDocument()
    expect(within(list).getAllByText(/Akademik, pracownia wspólna/)).toHaveLength(3)
  })
})
