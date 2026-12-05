import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { useAsync } from '../api/useAsync.ts'
import { Circles, Icon, type IconName } from '../components/ui/index.ts'
import { useSession } from './session.tsx'
import './AppShell.css'

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/', label: 'Start', icon: 'today', end: true },
  { to: '/radar', label: 'Radar', icon: 'radar' },
  { to: '/fuzje', label: 'Fuzje', icon: 'match' },
  { to: '/kolejna', label: 'Kolejna', icon: 'swap' },
  { to: '/ustawienia', label: 'Ustawienia', icon: 'settings' },
]

export function AppShell() {
  const api = useApi()
  const { userId, setUserId } = useSession()
  const users = useAsync(() => api.listDemoUsers(), 'users')
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)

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

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Przejdź do treści
      </a>

      <header className="topbar">
        <Link to="/" className="brand" aria-label="STYK, ekran Start">
          <Circles size={36} />
          <span className="brand__name">STYK</span>
        </Link>
        <div className="account">
          <Icon name="user" />
          <div className="account__meta">
            <label htmlFor="demo-account" className="account__label">
              Konto demo
            </label>
            <span id="demo-account-hint" className="account__hint">
              dane fikcyjne
            </span>
          </div>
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
      </header>

      {api.demo ? (
        <p className="demo-banner" role="note">
          <strong>Tryb demo.</strong> Fikcyjne osoby i dane przykładowe (fixtures). Konto zmienisz w prawym górnym rogu.
        </p>
      ) : (
        <p className="demo-banner" role="note">
          <strong>Konta demo (dane fikcyjne).</strong> Dopasowania liczy silnik HTTP API. Konto zmienisz w prawym górnym rogu.
        </p>
      )}

      <nav className="tabbar" aria-label="Główna nawigacja">
        <ul role="list" className="tabbar__list">
          {NAV.map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} end={item.end} className="tabbar__link">
                <Icon name={item.icon} size={22} />
                <span>{item.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <main id="main" ref={mainRef} className="main" tabIndex={-1}>
        <div className="main__inner">
          {/* key: po zmianie konta ekrany wczytują dane od nowa */}
          <Outlet key={userId} />
        </div>
      </main>
    </div>
  )
}
