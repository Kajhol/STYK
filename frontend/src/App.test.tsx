import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App.tsx'

afterEach(() => vi.unstubAllGlobals())

describe('App', () => {
  it('pokazuje "Działa", gdy /health zwraca ok', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'ok' }), { status: 200 })),
    )
    render(<App />)
    expect(await screen.findByText('Działa')).toBeInTheDocument()
  })

  it('pokazuje błąd, gdy API nie odpowiada', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    render(<App />)
    expect(await screen.findByText('Brak połączenia z API')).toBeInTheDocument()
  })
})
