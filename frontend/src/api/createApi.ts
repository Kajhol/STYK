import { createFixtureApi } from './fixtureApi.ts'
import { createHttpApi } from './httpApi.ts'
import type { StykApi } from './services.ts'

export type ApiMode = 'fixture' | 'http'

/**
 * Jedna zmienna środowiskowa (VITE_API_MODE=http | fixture) przełącza atrapę na prawdziwe API (3.8).
 * Domyślnie 'fixture', żeby UI działało bez uruchomionego backendu.
 */
export function resolveApiMode(): ApiMode {
  const raw = import.meta.env.VITE_API_MODE?.toLowerCase().trim()
  return raw === 'http' ? 'http' : 'fixture'
}

export function createApi(getActiveUserId?: () => string | undefined): StykApi {
  if (resolveApiMode() === 'http') {
    return createHttpApi({
      baseUrl: import.meta.env.VITE_API_BASE ?? '',
      getActiveUserId,
    })
  }
  return createFixtureApi()
}
