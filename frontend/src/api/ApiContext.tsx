import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { usePreferences } from '../app/preferences.tsx'
import type { StykApi } from './services.ts'

const ApiContext = createContext<StykApi | null>(null)

/** Metody asystenta AI; przy wyłączonym asystencie ekrany ich nie widzą, więc nie ma przycisków ani zapytań. */
const AI_METHODS = ['suggestNeed', 'suggestOffers', 'explainPlan', 'listNearMisses', 'listHabits'] as const

function withoutAi(api: StykApi): StykApi {
  const copy = { ...api }
  for (const method of AI_METHODS) delete copy[method]
  return copy
}

export function ApiProvider({ api, children }: { api: StykApi; children: ReactNode }) {
  const { aiAssist } = usePreferences()
  const value = useMemo(() => (aiAssist ? api : withoutAi(api)), [api, aiAssist])
  return <ApiContext.Provider value={value}>{children}</ApiContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useApi(): StykApi {
  const api = useContext(ApiContext)
  if (!api) throw new Error('useApi() poza <ApiProvider>')
  return api
}
