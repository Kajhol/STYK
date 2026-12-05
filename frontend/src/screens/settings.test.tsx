import { fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderApp } from '../test/renderApp.tsx'

describe('3.7 Dostępność: rozmiar czcionki i klawiatura (T14)', () => {
  beforeEach(() => {
    window.localStorage.clear()
    delete document.documentElement.dataset.theme
    delete document.documentElement.dataset.fontSize
  })

  it('3 rozmiary tekstu zapisują się w localStorage, ustawiają data-font-size i można je zresetować (motyw pozostaje jasny)', () => {
    window.localStorage.setItem('styk-theme', 'dark')
    renderApp('/ustawienia')
    expect(screen.getByRole('heading', { level: 1, name: 'Ustawienia i dostępność' })).toBeInTheDocument()
    expect(document.documentElement.dataset.theme).toBeUndefined()
    expect(window.localStorage.getItem('styk-theme')).toBeNull()

    // Rozmiar tekstu: 3 stopnie (md, lg, xl)
    fireEvent.click(screen.getByRole('radio', { name: /Większy/ }))
    expect(document.documentElement.dataset.fontSize).toBe('lg')
    expect(window.localStorage.getItem('styk-font-size')).toBe('lg')

    fireEvent.click(screen.getByRole('radio', { name: /Duży/ }))
    expect(document.documentElement.dataset.fontSize).toBe('xl')
    expect(window.localStorage.getItem('styk-font-size')).toBe('xl')

    // Przywrócenie domyślnego rozmiaru
    fireEvent.click(screen.getByRole('button', { name: /Przywróć domyślny rozmiar/ }))
    expect(window.localStorage.getItem('styk-font-size')).toBeNull()
    expect(document.documentElement.dataset.fontSize).toBe('md')
  })

  it('skip link prowadzi do głównej treści (#main), a nawigacja zawiera Ustawienia', () => {
    renderApp('/')
    const skip = screen.getByRole('link', { name: 'Przejdź do treści' })
    expect(skip).toHaveAttribute('href', '#main')
    expect(document.getElementById('main')).not.toBeNull()
    expect(screen.getByRole('link', { name: 'Ustawienia' })).toHaveAttribute('href', '/ustawienia')
  })
})
