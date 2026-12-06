import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useSearchParams } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { useAsync } from '../api/useAsync.ts'
import { FluidAura } from '../components/domain/FluidAura.tsx'
import { MicrosoftMark, VerifiedTag } from '../components/domain/Polsl.tsx'
import { loginErrorText } from '../components/domain/polslText.ts'
import { Icon, LogoMark, Notice, type IconName } from '../components/ui/index.ts'
import { AuthProvider, useUniversityAuth } from './auth.tsx'
import { useSession } from './session.tsx'
import './AppShell.css'

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/', label: 'Twój dzień', icon: 'today', end: true },
  { to: '/radar', label: 'Radar', icon: 'radar' },
  { to: '/fuzje', label: 'Fuzje', icon: 'match' },
  { to: '/powtorka', label: 'Powtórka', icon: 'swap' },
  { to: '/projekty', label: 'Projekty', icon: 'project' },
]

/**
 * Logowanie kontem Polsl w menu: przycisk z logo Microsoft albo, po zalogowaniu, znaczek „Polsl” i e-mail.
 * Nic nie pokazuje, gdy logowanie nie jest włączone (atrapa API, serwer bez STYK_MS_CLIENT_ID).
 */
function TopbarAuth() {
  const api = useApi()
  const auth = useUniversityAuth()
  if (auth.status !== 'success' || !auth.data?.providers.microsoft) return null
  const v = auth.data.me?.verification
  if (v) {
    return (
      <Link to="/ustawienia" className="topbar-login topbar-login--in">
        <VerifiedTag affiliation={v.affiliation} />
        <span className="topbar-login__text">
          <span className="topbar-login__label">Zalogowano</span>
          <span className="topbar-login__email">{v.email}</span>
        </span>
      </Link>
    )
  }
  return (
    <a className="topbar-login" href={api.microsoftLoginUrl}>
      <MicrosoftMark size={16} />
      <span className="topbar-login__text">
        Zaloguj{' '}
        <span className="topbar-login__more">kontem Polsl</span>
      </span>
    </a>
  )
}

/** Wynik powrotu z logowania Microsoft (`?login=ok` albo `?login_error=KOD`), na każdym ekranie. */
function LoginNotice() {
  const [params, setParams] = useSearchParams()
  const error = params.get('login_error')
  const ok = params.get('login') === 'ok'
  if (!error && !ok) return null
  const close = () => {
    const next = new URLSearchParams(params)
    for (const k of ['login', 'login_error', 'ms_error']) next.delete(k)
    setParams(next, { replace: true })
  }
  return (
    <div className="login-notice" aria-live="polite">
      {error ? (
        <Notice tone="error">{loginErrorText(error, params.get('ms_error'))}</Notice>
      ) : (
        <Notice tone="success">Zalogowano kontem Polsl.</Notice>
      )}
      <button type="button" className="login-notice__close" onClick={close}>
        <Icon name="plus" size={18} />
        <span className="visually-hidden">Zamknij komunikat</span>
      </button>
    </div>
  )
}

export function AppShell() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  )
}

function Shell() {
  const api = useApi()
  const { userId, setUserId } = useSession()
  const users = useAsync(() => api.listDemoUsers(), 'users')
  const meta = useAsync(() => (api.getMeta ? api.getMeta() : Promise.resolve(null)), 'meta')
  const { pathname } = useLocation()
  const badges = useAsync(
    async () => {
      const [asgs, fups] = await Promise.all([api.listAssignments(userId), api.listFollowUps(userId)])
      const fusions = asgs.filter(
        (a) =>
          ((a.status === 'PROPOSED' || a.status === 'PARTIALLY_ACCEPTED') &&
            (a.plan.hostId === userId ? a.hostDecision === 'PENDING' : a.requesterDecision === 'PENDING')) ||
          (a.status === 'CONFIRMED' && !(a.plan.hostId === userId ? a.hostConfirmedAt : a.requesterConfirmedAt)),
      ).length
      return { fusions, followUps: fups.length }
    },
    `badges-${userId}-${pathname}`,
  )
  const mainRef = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)
  // Menu jest przezroczyste nad pasem nagłówka; po przewinięciu dostaje tło, żeby było czytelne nad jasną treścią.
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  // Symulacja płynu w pasie nagłówka; bez niej (brak WebGL2, reduced motion) zostaje aura CSS.
  const [fluid, setFluid] = useState(false)
  const onFluid = useCallback((active: boolean) => setFluid(active), [])

  // Jeśli lista kont z API ma inny format ID (np. u_tomek w HTTP API vs u-tomek w fixtures), dopasuj aktywne konto.
  useEffect(() => {
    if (users.status !== 'success' || users.data.length === 0) return
    if (users.data.some((u) => u.id === userId)) return
    const normalized = userId.replaceAll('-', '_')
    const matched = users.data.find((u) => u.id.replaceAll('-', '_') === normalized) ?? users.data[0]
    setUserId(matched.id)
  }, [users, userId, setUserId])

  // Po zmianie ekranu przenieś focus na nagłówek h1, żeby czytnik ekranu ogłosił nowy widok.
  // Przy pierwszym wczytaniu nic nie robimy (porównanie ścieżek działa też przy podwójnym efekcie w StrictMode).
  useEffect(() => {
    if (previousPath.current === pathname) return
    previousPath.current = pathname
    const heading = mainRef.current?.querySelector<HTMLElement>('h1')
    if (heading) {
      heading.tabIndex = -1
      heading.focus()
    }
    window.scrollTo(0, 0)
  }, [pathname])

  const activeUser = users.status === 'success' ? users.data.find((u) => u.id === userId) : undefined
  const showDemoBanner = api.demo || (meta.status === 'success' && Boolean(meta.data?.demoMode))
  const badgeFor = (to: string) => {
    if (badges.status !== 'success') return 0
    if (to === '/fuzje') return badges.data.fusions
    if (to === '/powtorka') return badges.data.followUps
    return 0
  }

  return (
    <div className={`shell${fluid ? ' fluid-on' : ''}`}>
      <FluidAura onActive={onFluid} />
      <a className="skip-link" href="#main">
        Przejdź do treści
      </a>

      <header className="topbar" data-scrolled={scrolled ? 'true' : undefined}>
        <Link to="/" className="brand" aria-label="STYK, Twój dzień">
          <LogoMark size={42} />
          <span className="brand__name" aria-hidden="true">
            <span className="brand__s">S</span>
            <span className="brand__ty">TY</span>
            <span className="brand__k">K</span>
          </span>
        </Link>
        <nav className="tabbar" aria-label="Główna nawigacja">
          <ul role="list" className="tabbar__list">
            {NAV.map((item) => {
              const count = badgeFor(item.to)
              return (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.end} className="tabbar__link">
                    <Icon name={item.icon} size={22} />
                    <span>{item.label}</span>
                    {count > 0 ? (
                      <span className="tabbar__badge" aria-hidden="true">
                        {count}
                      </span>
                    ) : null}
                  </NavLink>
                </li>
              )
            })}
          </ul>
        </nav>
        <div className="topbar__right">
          <TopbarAuth />
          <NavLink to="/ustawienia" className="topbar-settings" aria-label="Ustawienia">
            <Icon name="settings" size={18} />
            <span className="topbar-settings__label">Ustawienia</span>
          </NavLink>
          <div className="account">
            <div className="account__meta">
              <label htmlFor="demo-account" className="account__label">
                Konto demo
              </label>
              <span id="demo-account-hint" className="account__hint">
                dane fikcyjne
              </span>
            </div>
            {activeUser ? (
              <span className="account__avatar" data-initial={activeUser.displayName.slice(0, 1).toUpperCase()} aria-hidden="true" />
            ) : null}
            <select
              id="demo-account"
              aria-describedby="demo-account-hint"
              data-user-id={userId}
              className="account__select"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
            >
              {users.status === 'success' ? (
                users.data.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.displayName}
                  </option>
                ))
              ) : (
                <option value={userId}>…</option>
              )}
            </select>
          </div>
        </div>
      </header>

      {showDemoBanner ? (
        <aside aria-label="Tryb demo" className="demo-banner-wrap">
          <p className="demo-banner" role="note">
            <span className="demo-banner__mark" aria-hidden="true" />
            {api.demo ? (
              <span>
                <strong>Tryb demo:</strong> fikcyjne osoby i dane przykładowe (fixtures). Konto zmienisz w prawym górnym rogu.
              </span>
            ) : (
              <span>
                <strong>Konta demo (dane fikcyjne):</strong> dopasowania liczy na żywo silnik STYK. Konto zmienisz u góry.
              </span>
            )}
          </p>
        </aside>
      ) : null}

      <LoginNotice />

      <main id="main" ref={mainRef} className="main" tabIndex={-1}>
        <div className="main__inner">
          {/* key: po zmianie konta ekrany wczytują dane od nowa */}
          <Outlet key={userId} />
        </div>
      </main>
    </div>
  )
}
