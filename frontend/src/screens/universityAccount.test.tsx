import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createFixtureApi } from '../api/fixtureApi.ts'
import { createHttpApi } from '../api/httpApi.ts'
import type { StykApi } from '../api/services.ts'
import type { Me } from '../api/types.ts'
import { renderApp } from '../test/renderApp.tsx'

const STUDENT: Me = {
  id: 'u_ab12cd34ef56',
  displayName: 'Igor Testowy',
  verification: {
    provider: 'microsoft',
    email: 'xy123456@student.polsl.pl',
    affiliation: 'student',
    verifiedAt: '2026-12-06T09:00:00+00:00',
  },
}

/** Atrapa z logowaniem: na fixtures, plus metody logowania jak w HTTP API. */
function apiWithLogin(me: Me | null, microsoft = true): StykApi & { logout: ReturnType<typeof vi.fn> } {
  const base = createFixtureApi({ delayMs: 0 })
  return Object.assign(base, {
    microsoftLoginUrl: '/api/auth/microsoft/login',
    getAuthProviders: async () => ({ microsoft }),
    getMe: async () => {
      if (!me) throw new Error('401')
      return me
    },
    logout: vi.fn(async () => {}),
  })
}

describe('Logowanie kontem Polsl (Ustawienia)', () => {
  it('na atrapie pokazuje tylko informację o kontach demo, bez przycisku logowania', async () => {
    renderApp('/ustawienia')
    expect(await screen.findByText(/Logowanie kontem Polsl nie jest włączone/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Zaloguj przez Microsoft/ })).toBeNull()
  })

  it('serwer bez konfiguracji Microsoft: też tylko konta demo', async () => {
    renderApp('/ustawienia', apiWithLogin(null, false))
    expect(await screen.findByText(/Logowanie kontem Polsl nie jest włączone/)).toBeInTheDocument()
  })

  it('niezalogowany: link do logowania Microsoft (pełna nawigacja, nie fetch)', async () => {
    renderApp('/ustawienia', apiWithLogin({ id: 'u-tomek', displayName: 'Tomek', verification: null }))
    const link = await screen.findByRole('link', { name: 'Zaloguj przez Microsoft (konto Polsl)' })
    expect(link).toHaveAttribute('href', '/api/auth/microsoft/login')
  })

  it('zalogowany student: odznaka słowem i ikoną, e-mail i wylogowanie', async () => {
    const api = apiWithLogin(STUDENT)
    renderApp('/ustawienia?login=ok', api)
    expect(await screen.findByText('Student Polsl')).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByText(/xy123456@student\.polsl\.pl/)).toBeInTheDocument()
    expect(screen.getByText('Zalogowano kontem Polsl.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Wyloguj konto Polsl' }))
    await waitFor(() => expect(api.logout).toHaveBeenCalledOnce())
  })

  it('błąd powrotu z logowania jest pokazany po polsku (np. zgoda administratora uczelni)', async () => {
    renderApp('/ustawienia?login_error=MS_DENIED&ms_error=consent_required', apiWithLogin(null))
    expect(await screen.findByRole('alert')).toHaveTextContent(/wymaga zgody administratora/)
  })

  it('obca domena: prośba o konto @student.polsl.pl', async () => {
    renderApp('/ustawienia?login_error=DOMAIN_NOT_ALLOWED', apiWithLogin(null))
    expect(await screen.findByRole('alert')).toHaveTextContent('Użyj konta @student.polsl.pl albo @polsl.pl.')
  })
})

describe('Logowanie kontem Polsl (menu u góry)', () => {
  const topbar = () => within(document.querySelector<HTMLElement>('.topbar')!)

  it('atrapa bez logowania: w menu nie ma przycisku', async () => {
    renderApp('/')
    await screen.findByRole('heading', { level: 1, name: 'Twój dzień' })
    expect(topbar().queryByRole('link', { name: /Zaloguj/ })).toBeNull()
  })

  it('niezalogowany: przycisk „Zaloguj kontem Polsl” prowadzi do logowania Microsoft; konto demo zostaje', async () => {
    renderApp('/', apiWithLogin({ id: 'u-tomek', displayName: 'Tomek', verification: null }))
    const link = await topbar().findByRole('link', { name: 'Zaloguj kontem Polsl' })
    expect(link).toHaveAttribute('href', '/api/auth/microsoft/login')
    expect(screen.getByLabelText(/Konto demo/)).toBeInTheDocument()
  })

  it('zalogowany: znaczek „Polsl” z pełnym opisem dla czytnika i e-mail, link do Ustawień', async () => {
    renderApp('/', apiWithLogin(STUDENT))
    const link = await topbar().findByRole('link', { name: /Student Polsl: konto potwierdzone logowaniem uczelnianym/ })
    expect(link).toHaveAttribute('href', '/ustawienia')
    expect(link).toHaveTextContent('xy123456@student.polsl.pl')
    expect(screen.getByLabelText(/Konto demo/)).toBeInTheDocument()
  })

  it('komunikat po powrocie z logowania widać na ekranie startowym i da się go zamknąć', async () => {
    renderApp('/?login=ok', apiWithLogin(STUDENT))
    expect(await screen.findByText('Zalogowano kontem Polsl.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Zamknij komunikat' }))
    await waitFor(() => expect(screen.queryByText('Zalogowano kontem Polsl.')).toBeNull())
  })
})

describe('Klient HTTP: /api/auth i /api/me', () => {
  it('mapuje verification ze snake_case i wylogowuje POST-em', async () => {
    const calls: string[] = []
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      calls.push(`${init?.method ?? 'GET'} ${url}`)
      if (url === '/api/auth/providers') return Response.json({ microsoft: true, demo: true })
      if (url === '/api/me')
        return Response.json({
          id: STUDENT.id,
          display_name: 'Igor Testowy',
          verification: {
            provider: 'microsoft',
            email: 'xy123456@student.polsl.pl',
            affiliation: 'student',
            verified_at: '2026-12-06T09:00:00+00:00',
          },
        })
      if (url === '/api/auth/logout') return Response.json({ ok: true })
      return Response.json({ error: { status: 404 } }, { status: 404 })
    })
    const api = createHttpApi({ fetchImpl })
    expect(api.microsoftLoginUrl).toBe('/api/auth/microsoft/login')
    expect(await api.getAuthProviders!()).toEqual({ microsoft: true })
    expect(await api.getMe!()).toEqual(STUDENT)
    await api.logout!()
    expect(calls).toEqual(['GET /api/auth/providers', 'GET /api/me', 'POST /api/auth/logout'])
  })
})
