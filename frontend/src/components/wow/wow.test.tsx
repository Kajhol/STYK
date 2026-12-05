import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { SimulationResult } from '../../api/types.ts'
import { ConfirmMinutes } from './ConfirmMinutes.tsx'
import { MatcherComparison } from './MatcherComparison.tsx'
import { PotentialSlider } from './PotentialSlider.tsx'

describe('WOW 1 ConfirmMinutes', () => {
  it('pokazuje pytanie z propsów i oddaje decyzję', () => {
    const onYes = vi.fn()
    const onNo = vi.fn()
    render(<ConfirmMinutes question="Masz 7 minut?" reason="Bo tak" minutes={7} onYes={onYes} onNo={onNo} />)
    expect(screen.getByRole('heading', { name: 'Masz 7 minut?' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tak, mam 7 minut' }))
    fireEvent.click(screen.getByRole('button', { name: 'Nie tym razem' }))
    expect(onYes).toHaveBeenCalledOnce()
    expect(onNo).toHaveBeenCalledOnce()
  })
})

const result = (extraMinutes: number, people: number, added: number): SimulationResult => ({
  patch: { extraMinutes },
  baselineCount: 1,
  hypotheticalCount: 1 + added,
  added: Array.from({ length: added }, (_, i) => ({
    key: `k${i}`,
    title: `Możliwość ${i}`,
    requiredExtraMinutes: 5,
    participantCount: 2,
    explanation: 'Wyjaśnienie.',
  })),
  removed: [],
  uniqueOtherPeopleCount: people,
  alternativeNotCumulative: true,
})

describe('WOW 2 PotentialSlider', () => {
  it('liczby bierze wyłącznie z wyniku symulatora', () => {
    render(
      <PotentialSlider savedMinutes={0} value={5} max={15} step={5} onChange={() => {}} result={result(5, 2, 2)} onApply={() => {}} />,
    )
    expect(screen.getByText('+5 min odblokuje 2 nowe osoby w 2 nowych możliwościach.')).toBeInTheDocument()
    expect(screen.getByText(/To alternatywy/)).toBeInTheDocument()
  })
  it('suwak i pole liczbowe zmieniają wartość; Zastosuj nieaktywne bez zmiany', () => {
    const onChange = vi.fn()
    render(
      <PotentialSlider savedMinutes={5} value={5} max={15} step={5} onChange={onChange} result={result(5, 0, 0)} onApply={() => {}} />,
    )
    expect(screen.getByRole('button', { name: 'Zastosuj 5 min' })).toBeDisabled()
    fireEvent.change(screen.getByRole('slider', { name: 'Dodatkowe minuty' }), { target: { value: '10' } })
    fireEvent.change(screen.getByRole('spinbutton', { name: /pole liczbowe/ }), { target: { value: '15' } })
    expect(onChange).toHaveBeenNthCalledWith(1, 10)
    expect(onChange).toHaveBeenNthCalledWith(2, 15)
  })
})

describe('WOW 3 MatcherComparison', () => {
  it('pokazuje liczby z propsów tekstem', () => {
    render(
      <MatcherComparison
        totalNeeds={10}
        baseline={{ covered: 3, label: 'Zwykły matcher', description: 'a' }}
        styk={{ covered: 8, label: 'STYK', description: 'b' }}
        synthetic={false}
      />,
    )
    expect(screen.getByText('Zwykły matcher').closest('div')).toHaveTextContent('3/10 potrzeb pokrytych')
    expect(screen.getByText('STYK').closest('div')).toHaveTextContent('8/10 potrzeb pokrytych')
    expect(screen.queryByText('Dane przykładowe')).not.toBeInTheDocument()
  })
})
