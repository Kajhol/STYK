import { createContext, useContext, useState, type ReactNode } from 'react'

type Session = { userId: string; setUserId: (id: string) => void }

const SessionContext = createContext<Session | null>(null)

/**
 * Aktywne konto demo (§10: „przełączane konta demo z jasną etykietą”).
 * W prawdziwym API użytkownik wynika z sesji, a nie z wyboru w UI.
 */
export function SessionProvider({ initialUserId = 'u-tomek', children }: { initialUserId?: string; children: ReactNode }) {
  const [userId, setUserId] = useState(initialUserId)
  return <SessionContext.Provider value={{ userId, setUserId }}>{children}</SessionContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useSession(): Session {
  const s = useContext(SessionContext)
  if (!s) throw new Error('useSession() poza <SessionProvider>')
  return s
}
