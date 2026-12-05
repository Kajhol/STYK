import * as demo from '../fixtures/demo.ts'
import { ApiError, type StykApi } from './services.ts'
import type { Opportunity, ParsedIntent, Preferences } from './types.ts'

const clone = <T,>(value: T): T => structuredClone(value)

/**
 * Atrapa API na fixtures. Trzyma stan w pamięci (zgody, preferencje), żeby flow dało się przeklikać.
 * NIE liczy niczego: zwraca przygotowane odpowiedzi. Prawdziwe wyniki da silnik w backendzie.
 */
export function createFixtureApi({ delayMs = 300 }: { delayMs?: number } = {}): StykApi {
  const state = {
    preferences: clone(demo.me.preferences),
    opportunities: clone(demo.opportunities),
  }
  const wait = <T,>(value: T) =>
    new Promise<T>((resolve) => setTimeout(() => resolve(clone(value)), delayMs))

  const find = (id: string): Opportunity => {
    const found = state.opportunities.find((o) => o.id === id)
    if (!found) throw new ApiError(404, 'Nie ma takiej propozycji.')
    return found
  }

  return {
    demo: true,

    getMe: () => wait({ ...demo.me, preferences: state.preferences }),

    updatePreferences: (patch: Partial<Preferences>) => {
      state.preferences = { ...state.preferences, ...patch }
      return wait(state.preferences)
    },

    parseIntent: (draft) => {
      if (!draft.text.trim()) return Promise.reject(new ApiError(400, 'Wpisz choć kilka słów.'))
      // Atrapa: zawsze zwraca przykładową interpretację planu Leny, z tekstem użytkownika.
      const parsed: ParsedIntent = { ...demo.parsedLenaPlan, draft: { ...demo.parsedLenaPlan.draft, ...draft } }
      return wait(parsed)
    },

    answerResource: (resourceId, answer) => {
      const unlocks = resourceId === 'r-lena-cpp' && answer === 'YES'
      return wait({ opportunityId: unlocks ? 'o-olek-cpp' : null })
    },

    listOpportunities: () => wait(state.opportunities),

    getOpportunity: async (id) => wait(find(id)),

    consent: async (id, response, version) => {
      const opp = find(id)
      if (opp.version !== version) throw new ApiError(409, 'Propozycja się zmieniła. Sprawdź nowe warunki.')
      opp.roles = opp.roles.map((r) => (r.isMe ? { ...r, consent: response } : r))
      if (response === 'NO') opp.status = 'DECLINED'
      else if (response === 'REVOKED') opp.status = 'CANCELLED'
      else if (opp.roles.every((r) => r.consent === 'YES')) opp.status = 'ACCEPTED'
      return wait(opp)
    },

    simulate: (patch) => {
      const steps = Object.keys(demo.simulationByMinutes).map(Number)
      const nearest = steps.reduce((a, b) => (Math.abs(b - patch.extraMinutes) < Math.abs(a - patch.extraMinutes) ? b : a))
      return wait({ ...demo.simulationByMinutes[nearest], patch })
    },

    getComparison: () => wait(demo.comparison),
  }
}
