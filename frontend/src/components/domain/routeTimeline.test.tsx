import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createFixtureApi } from '../../api/fixtureApi.ts'
import { renderApp } from '../../test/renderApp.tsx'

describe('3.4 Schemat kampusu (Along) i oś czasu (Together)', () => {
  it('Along (scenariusz A): schemat SVG z podpisem, przełącznik bazowa vs fuzja, lista kroków i punkt spoza planu', async () => {
    renderApp('/plan/nowy?preset=ksero')
    fireEvent.click(await screen.findByRole('button', { name: 'Opublikuj plan' }))
    await screen.findByText('3 potrzeby')

    const svg = screen.getByRole('img', { name: /Schemat trasy/ })
    expect(svg).toBeInTheDocument()
    expect(svg).toHaveAttribute('data-mode', 'fusion')
    expect(screen.getByText(/Schemat kampusu \(punkty publiczne\), czasy szacunkowe/)).toBeInTheDocument()

    // Przełącznik porównania trasy (P1): bazowa vs z fuzją
    const baseBtn = screen.getByRole('button', { name: /Tylko bazowa \(18 min\)/ })
    const fusionBtn = screen.getByRole('button', { name: /Z fuzją \(24 min, \+6 min\)/ })
    expect(fusionBtn).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(baseBtn)
    expect(baseBtn).toHaveAttribute('aria-pressed', 'true')
    expect(svg).toHaveAttribute('data-mode', 'base')
    fireEvent.click(fusionBtn)
    expect(svg).toHaveAttribute('data-mode', 'fusion')

    // Lista kroków jako alternatywa dostępna z klawiatury
    const list = screen.getByRole('list', { name: 'Lista kroków trasy' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(4)
    expect(within(list).getByText(/Przejście ok\. 5 min → Ksero przy bibliotece/)).toBeInTheDocument()
    expect(within(list).getByText(/Przejście ok\. 6 min → Sklep elektroniczny/)).toBeInTheDocument()
    expect(within(list).getByText(/Przejście ok\. 7 min → Wydział, hol/)).toBeInTheDocument()

    // Fokus z klawiatury podświetla krok i odpowiadający mu punkt na schemacie
    fireEvent.focus(items[1])
    expect(items[1]).toHaveAttribute('data-active')
    expect(svg.querySelector('.route__node--active')).not.toBeNull()

    // Punkt odrzucony spoza planu jest też opisany tekstowo
    const outsideNote = screen.getByText(/Spoza trasy \(niedozwolone w planie\):/).closest('p') as HTMLElement
    expect(outsideNote).toHaveTextContent('Punkt odbioru paczek')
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
