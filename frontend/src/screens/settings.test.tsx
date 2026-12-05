import { fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderApp } from '../test/renderApp.tsx'

describe('3.7 Dostępność: motywy, rozmiar czcionki i klawiatura (T14)', () => {
  beforeEach(() => {
    window.localStorage.clear()
    delete document.documentElement.dataset.theme
    delete document.documentElement.dataset.fontSize
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('przełącznik motywu (jasny / ciemny / wysoki kontrast) i 3 rozmiary tekstu zapisują się w localStorage i ustawiają data-*', () => {
    renderApp('/ustawienia')
    expect(screen.getByRole('heading', { level: 1, name: 'Ustawienia i dostępność' })).toBeInTheDocument()

    // Motyw ciemny
    fireEvent.click(screen.getByRole('radio', { name: /Ciemny/ }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(window.localStorage.getItem('styk-theme')).toBe('dark')

    // Motyw wysoki kontrast
    fireEvent.click(screen.getByRole('radio', { name: /Wysoki kontrast/ }))
    expect(document.documentElement.dataset.theme).toBe('contrast')
    expect(window.localStorage.getItem('styk-theme')).toBe('contrast')

    // Rozmiar tekstu: 3 stopnie (md, lg, xl)
    fireEvent.click(screen.getByRole('radio', { name: /Większy/ }))
    expect(document.documentElement.dataset.fontSize).toBe('lg')
    expect(window.localStorage.getItem('styk-font-size')).toBe('lg')

    fireEvent.click(screen.getByRole('radio', { name: /Duży/ }))
    expect(document.documentElement.dataset.fontSize).toBe('xl')
    expect(window.localStorage.getItem('styk-font-size')).toBe('xl')

    // Przywrócenie domyślnych ustawień
    fireEvent.click(screen.getByRole('button', { name: /Przywróć domyślne/ }))
    expect(window.localStorage.getItem('styk-theme')).toBeNull()
    expect(window.localStorage.getItem('styk-font-size')).toBeNull()
    expect(document.documentElement.dataset.fontSize).toBe('md')
  })

  it('domyślny motyw respektuje prefers-color-scheme: dark gdy brak zapisanego wyboru', () => {
    const original = window.matchMedia
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: query === '(prefers-color-scheme: dark)',
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      })),
    })

    try {
      renderApp('/ustawienia')
      expect(document.documentElement.dataset.theme).toBe('dark')
      expect(screen.getByRole('radio', { name: /Ciemny/ })).toBeChecked()
    } finally {
      Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: original })
    }
  })

  it('skip link prowadzi do głównej treści (#main), a nawigacja zawiera Ustawienia', () => {
    renderApp('/')
    const skip = screen.getByRole('link', { name: 'Przejdź do treści' })
    expect(skip).toHaveAttribute('href', '#main')
    expect(document.getElementById('main')).not.toBeNull()
    expect(screen.getByRole('link', { name: 'Ustawienia' })).toHaveAttribute('href', '/ustawienia')
  })
})
