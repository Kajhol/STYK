import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Button, LoadingState, Notice, Tabs, TextField, ToggleChip } from './index.ts'

describe('Button', () => {
  it('disabled nie wywołuje akcji', () => {
    const onClick = vi.fn()
    render(<Button disabled onClick={onClick}>Zapisz</Button>)
    fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }))
    expect(onClick).not.toHaveBeenCalled()
  })
  it('stan błędu jest w aria-invalid', () => {
    render(<Button invalid>Spróbuj ponownie</Button>)
    expect(screen.getByRole('button')).toHaveAttribute('aria-invalid', 'true')
  })
})

describe('TextField', () => {
  it('ma etykietę, a błąd jest powiązany z polem i ogłaszany', () => {
    render(<TextField label="Minuty" hint="Od 0 do 120" error="Za dużo" />)
    const input = screen.getByLabelText('Minuty')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Od 0 do 120 Za dużo')
    expect(screen.getByRole('alert')).toHaveTextContent('Za dużo')
  })
})

describe('ToggleChip', () => {
  it('przełącza aria-pressed', () => {
    function Demo() {
      const [on, setOn] = useState(false)
      return <ToggleChip pressed={on} onClick={() => setOn(!on)}>Tekstem</ToggleChip>
    }
    render(<Demo />)
    const chip = screen.getByRole('button', { name: /Tekstem/ })
    expect(chip).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(chip)
    expect(chip).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('Notice i LoadingState', () => {
  it('błąd ma role="alert", inne role="status"', () => {
    render(
      <>
        <Notice tone="error">Nie udało się</Notice>
        <Notice tone="success">Zapisano</Notice>
      </>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się')
    expect(screen.getByRole('status')).toHaveTextContent('Zapisano')
  })
  it('ładowanie ogłasza tekst', () => {
    render(<LoadingState label="Wczytuję propozycje…" />)
    expect(screen.getByRole('status')).toHaveTextContent('Wczytuję propozycje…')
  })
})

describe('Tabs', () => {
  it('strzałki przełączają zakładki', () => {
    function Demo() {
      const [sel, setSel] = useState('a')
      return (
        <Tabs
          label="Statusy"
          selected={sel}
          onSelect={setSel}
          items={[
            { id: 'a', label: 'Pierwsza', panel: 'Panel A' },
            { id: 'b', label: 'Druga', panel: 'Panel B' },
          ]}
        />
      )
    }
    render(<Demo />)
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Pierwsza' }), { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: 'Druga' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Panel B')
  })
})
