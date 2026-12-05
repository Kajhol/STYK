import { createContext, useContext, useState, type ReactNode } from 'react'

type Session = { userId: string; setUserId: (id: string) => void }

const SessionContext = createContext<Session | null>(null)

/** Ostatnio wybrane konto demo — dostępne dla klienta HTTP (nagłówek X-Demo-User). */
let currentUserId = 'u-tomek'

// eslint-disable-next-line react/only-export-components
export function getActiveUserId(): string {
  return currentUserId
}

/**
 * Aktywne konto demo (§10: „przełączane konta demo z jasną etykietą”).
 * Startowe konto z adresu (`?konto=u_ola` lub `?konto=u-ola`): osobna karta dla każdej osoby.
 */
function userFromUrl(): string | null {
  if (typeof window === 'undefined') return null
  return new URLSearchParams(window.location.search).get('konto')
}

export function SessionProvider({ initialUserId = 'u-tomek', children }: { initialUserId?: string; children: ReactNode }) {
  const [userId, setUserIdState] = useState(() => {
    const start = userFromUrl() ?? initialUserId
    currentUserId = start
    return start
  })

  function setUserId(next: string) {
    currentUserId = next
    setUserIdState(next)
  }

  return <SessionContext.Provider value={{ userId, setUserId }}>{children}</SessionContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useSession(): Session {
  const s = useContext(SessionContext)
  if (!s) throw new Error('useSession() poza <SessionProvider>')
  return s
}
