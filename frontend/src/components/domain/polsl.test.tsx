import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PersonName } from './Polsl.tsx'

describe('PersonName / VerifiedTag', () => {
  it('bez konta Polsl: samo imię, bez tagu', () => {
    render(<PersonName name="Ola" affiliation={null} />)
    expect(screen.getByText('Ola')).toBeInTheDocument()
    expect(screen.queryByText(/konto potwierdzone/)).toBeNull()
  })

  it('z kontem Polsl: krótki tag na ekranie i pełny opis dla czytnika (nie „weryfikacja USOS”)', () => {
    render(<PersonName name="Julia" affiliation="staff" />)
    expect(screen.getByText('Kadra Polsl: konto potwierdzone logowaniem uczelnianym')).toBeInTheDocument()
    expect(screen.getByText('Polsl')).toBeInTheDocument()
  })
})
