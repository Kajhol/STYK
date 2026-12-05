import { createFixtureApi } from './fixtureApi.ts'
import { createHttpApi } from './httpApi.ts'
import type { StykApi } from './services.ts'

export type ApiMode = 'fixture' | 'http'

/**
 * Jedna zmienna środowiskowa (VITE_API_MODE=http | fixture) przełącza prawdziwe API na atrapę (3.8).
 * Domyślnie 'http': UI gada z backendem (silnik, mapa kampusu, zapis w bazie). Atrapa na fixtures
 * tylko jawnie, VITE_API_MODE=fixture (praca nad UI bez backendu). Testy używają atrapy wprost (renderApp).
 */
export function resolveApiMode(): ApiMode {
  const raw = import.meta.env.VITE_API_MODE?.toLowerCase().trim()
  return raw === 'fixture' ? 'fixture' : 'http'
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
