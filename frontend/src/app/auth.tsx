import { createContext, useContext, type ReactNode } from 'react'
import { useApi } from '../api/ApiContext.tsx'
import type { AuthProviders, Me } from '../api/types.ts'
import { useAsync, type AsyncState } from '../api/useAsync.ts'

/** null = logowanie Polsl niedostępne (atrapa API albo serwer bez STYK_MS_CLIENT_ID). */
export type UniversityAuth = { providers: AuthProviders; me: Me | null } | null
type AuthState = AsyncState<UniversityAuth> & { reload: () => void }

const AuthContext = createContext<AuthState | null>(null)

function useLoadAuth(): AuthState {
  const api = useApi()
  return useAsync<UniversityAuth>(async () => {
    if (!api.getAuthProviders || !api.getMe) return null
    const providers = await api.getAuthProviders()
    if (!providers.microsoft) return { providers, me: null }
    const me = await api.getMe().catch(() => null) // brak sesji = po prostu niezalogowany
    return { providers, me }
  }, 'university-auth')
}

/** Jeden stan logowania Polsl dla menu u góry i karty w Ustawieniach (wylogowanie w jednym miejscu odświeża drugie). */
export function AuthProvider({ children }: { children: ReactNode }) {
  const state = useLoadAuth()
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useUniversityAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useUniversityAuth wymaga <AuthProvider> (AppShell)')
  return ctx
}
