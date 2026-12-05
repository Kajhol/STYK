import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { useAsync } from '../api/useAsync.ts'
import { Icon, type IconName } from '../components/ui/index.ts'
import { useSession } from './session.tsx'
import './AppShell.css'

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/', label: 'Twój dzień', icon: 'today', end: true },
  { to: '/radar', label: 'Radar', icon: 'radar' },
  { to: '/fuzje', label: 'Fuzje', icon: 'match' },
  { to: '/kolejna', label: 'Kolejna', icon: 'swap' },
]

export function AppShell() {
  const api = useApi()
  const { userId, setUserId } = useSession()
  const users = useAsync(() => api.listDemoUsers(), 'users')
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)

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
        <Link to="/" className="brand" aria-label="STYK, Twój dzień">
          <svg className="brand__mark" viewBox="0 0 40 16" aria-hidden="true">
            <line x1="6" y1="8" x2="34" y2="8" />
            <circle cx="6" cy="8" r="5" className="brand__stop brand__stop--a" />
            <circle cx="34" cy="8" r="5" className="brand__stop brand__stop--b" />
          </svg>
          <span className="brand__name">STYK</span>
        </Link>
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
        <div className="account">
          <label htmlFor="demo-account" className="account__label">
            Konto demo <span className="visually-hidden">(dane fikcyjne)</span>
          </label>
          <select
            id="demo-account"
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
          <span className="demo-banner__mark" aria-hidden="true" />
          <span>
            <strong>Tryb demo:</strong> fikcyjne osoby i dane przykładowe, nie wynik silnika.
          </span>
        </p>
      ) : null}

      <main id="main" ref={mainRef} className="main" tabIndex={-1}>
        <div className="main__inner">
          {/* key: po zmianie konta ekrany wczytują dane od nowa */}
          <Outlet key={userId} />
        </div>
      </main>
    </div>
  )
}
