import { createContext, useContext, useState, type ReactNode } from 'react'

type Session = { userId: string; setUserId: (id: string) => void }

const SessionContext = createContext<Session | null>(null)

/**
 * Aktywne konto demo (§10: „przełączane konta demo z jasną etykietą”).
 * W prawdziwym API użytkownik wynika z sesji, a nie z wyboru w UI.
 */
/** Startowe konto z adresu (`?konto=u-ola`): na demo osobna karta przeglądarki dla każdej osoby. */
function userFromUrl(): string | null {
  if (typeof window === 'undefined') return null
  return new URLSearchParams(window.location.search).get('konto')
}

export function SessionProvider({ initialUserId = 'u-tomek', children }: { initialUserId?: string; children: ReactNode }) {
  const [userId, setUserId] = useState(() => userFromUrl() ?? initialUserId)
  return <SessionContext.Provider value={{ userId, setUserId }}>{children}</SessionContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useSession(): Session {
  const s = useContext(SessionContext)
  if (!s) throw new Error('useSession() poza <SessionProvider>')
  return s
}
