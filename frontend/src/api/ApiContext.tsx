import { createContext, useContext, type ReactNode } from 'react'
import type { StykApi } from './services.ts'

const ApiContext = createContext<StykApi | null>(null)

export function ApiProvider({ api, children }: { api: StykApi; children: ReactNode }) {
  return <ApiContext.Provider value={api}>{children}</ApiContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useApi(): StykApi {
  const api = useContext(ApiContext)
  if (!api) throw new Error('useApi() poza <ApiProvider>')
  return api
}
