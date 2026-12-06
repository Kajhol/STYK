import { fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createFixtureApi } from '../../api/fixtureApi.ts'
import { renderApp } from '../../test/renderApp.tsx'

describe('Jak działa STYK (podpowiedź na Starcie)', () => {
  beforeEach(() => window.localStorage.clear())

  it('pokazuje trzy kroki i zakładki, chowa się po „Rozumiem” i wraca z pigułki', async () => {
    renderApp('/', createFixtureApi({ delayMs: 0 }), 'u-tomek')
    expect(await screen.findByRole('heading', { name: 'Jak działa STYK' })).toBeInTheDocument()
    expect(screen.getByText('Silnik łączy potrzeby')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Powtórka: prywatna zgoda/ })).toHaveAttribute('href', '/powtorka')

    fireEvent.click(screen.getByRole('button', { name: 'Rozumiem' }))
    expect(screen.queryByRole('heading', { name: 'Jak działa STYK' })).not.toBeInTheDocument()
    expect(window.localStorage.getItem('styk-how-it-works')).toBe('hidden')

    fireEvent.click(screen.getByRole('button', { name: /Jak działa STYK\?/ }))
    expect(screen.getByRole('heading', { name: 'Jak działa STYK' })).toBeInTheDocument()
  })
})
