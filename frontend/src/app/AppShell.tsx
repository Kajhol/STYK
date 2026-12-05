import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { Circles, Icon, type IconName } from '../components/ui/index.ts'
import './AppShell.css'

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/', label: 'Dzisiaj', icon: 'today', end: true },
  { to: '/mozliwosci', label: 'Możliwości', icon: 'match' },
  { to: '/potencjal', label: 'Potencjał', icon: 'potential' },
  { to: '/moje', label: 'Moje', icon: 'mine' },
]

export function AppShell() {
  const api = useApi()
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
      heading.focus({ preventScroll: false })
    }
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Przejdź do treści
      </a>

      <header className="topbar">
        <Link to="/" className="brand" aria-label="STYK, ekran Dzisiaj">
          <Circles size={36} />
          <span className="brand__name">STYK</span>
        </Link>
        <NavLink to="/ustawienia" className="topbar__settings">
          <Icon name="settings" />
          <span>Ustawienia</span>
        </NavLink>
      </header>

      {api.demo ? (
        <p className="demo-banner" role="note">
          <strong>Tryb demo.</strong> Dane przykładowe, nie wynik silnika.
        </p>
      ) : null}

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
          <Outlet />
        </div>
      </main>
    </div>
  )
}
