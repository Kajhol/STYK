import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createFixtureApi } from '../api/fixtureApi.ts'
import { createHttpApi } from '../api/httpApi.ts'
import type { StykApi } from '../api/services.ts'
import type { Need, NeedSuggestion, OfferHints } from '../api/types.ts'
import { renderApp } from '../test/renderApp.tsx'

/** Atrapa z asystentem: odpowiedzi są stałe, bo tu sprawdzamy UI, nie reguły ani LLM (te testuje backend). */
function apiWithAssistant(suggestion: NeedSuggestion, offers: OfferHints) {
  const api: StykApi = createFixtureApi({ delayMs: 0 })
  const alternative: NeedSuggestion = { ...suggestion, draft: { ...suggestion.draft, deadlineAt: tomorrowAt(19), serviceMinutes: 20 } }
  const suggestNeed = vi.fn(async () => [suggestion, alternative])
  const suggestOffers = vi.fn(async () => offers)
  return { api: { ...api, suggestNeed, suggestOffers } as StykApi, suggestNeed, suggestOffers }
}

const tomorrowAt = (h: number, m = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setHours(h, m, 0, 0)
  return d.toISOString()
}

const SUGGESTION: NeedSuggestion = {
  draft: {
    title: 'Naprawa spodni',
    requiredTags: ['naprawa_odziezy'],
    allowedModes: ['TOGETHER'],
    placeId: 'pracownia',
    earliestAt: tomorrowAt(18),
    deadlineAt: tomorrowAt(21),
    serviceMinutes: 15,
    maxCostGrosz: 0,
  },
  suggested: ['requiredTags', 'allowedModes', 'placeId', 'earliestAt', 'serviceMinutes'],
  source: 'rules',
}

const OFFERS: OfferHints = {
  hints: [{ tag: 'zakup', type: 'TASK', label: 'Drobny zakup w zaakceptowanym sklepie', reason: 'Mijasz sklep po drodze.' }],
  source: 'llm',
}

describe('Asystent wpisu (AI-1): propozycje A/B/C pod opisem', () => {
  it('po chwili pokazuje propozycje; wybór wypełnia pola, ale nic nie wysyła', async () => {
    const { api, suggestNeed } = apiWithAssistant(SUGGESTION, OFFERS)
    const createNeed = vi.spyOn(api, 'createNeed')
    renderApp('/potrzeba/nowa', api, 'u-julia')

    const text = await screen.findByLabelText(/Czego potrzebujesz/)
    fireEvent.change(text, { target: { value: 'Rozdarły mi się spodnie, jutro od 18' } })
    const first = await screen.findByRole('button', { name: /^A: naprawa ubrań · razem · .* · do 21:00 jutro$/ })
    expect(screen.getByRole('button', { name: /^B: .*do 19:00 jutro$/ })).toBeInTheDocument()
    expect(screen.getByText(/Propozycje z reguł \(bez AI\)/)).toBeInTheDocument()
    expect(suggestNeed).toHaveBeenCalledTimes(1)
    expect(suggestNeed).toHaveBeenCalledWith('u-julia', 'Rozdarły mi się spodnie, jutro od 18')
    // Dopóki nic nie wybrano, formularz jest nietknięty.
    expect(screen.getByRole('button', { name: 'naprawa ubrań' })).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(first)
    expect(await screen.findByText('Uzupełniono pola z opisu')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^B:/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'naprawa ubrań' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Po drodze' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByLabelText('Gdzie (publiczny punkt)')).toHaveValue('pracownia')
    expect(screen.getByLabelText('Dzień')).toHaveValue('1')
    expect(screen.getByLabelText('Najwcześniej (jutro)')).toHaveValue('18:00')
    expect(screen.getByLabelText('Ile to zajmie (min)')).toHaveValue(15)
    expect(text).toHaveValue('Rozdarły mi się spodnie, jutro od 18') // opis użytkownika zostaje
    expect(createNeed).not.toHaveBeenCalled()
  })

  it('„Odrzuć” chowa propozycje i nie zmienia formularza', async () => {
    const { api } = apiWithAssistant(SUGGESTION, OFFERS)
    renderApp('/potrzeba/nowa', api, 'u-julia')
    fireEvent.change(await screen.findByLabelText(/Czego potrzebujesz/), { target: { value: 'Rozdarły mi się spodnie' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Odrzuć propozycje' }))
    expect(screen.queryByRole('button', { name: /^A:/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'naprawa ubrań' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('bez asystenta w API (atrapa) nic się nie pojawia', async () => {
    renderApp('/potrzeba/nowa', createFixtureApi({ delayMs: 0 }), 'u-julia')
    fireEvent.change(await screen.findByLabelText(/Czego potrzebujesz/), { target: { value: 'Rozdarły mi się spodnie' } })
    await new Promise((r) => setTimeout(r, 700))
    expect(screen.queryByRole('button', { name: 'Odrzuć propozycje' })).not.toBeInTheDocument()
  })
})

describe('Ukryte zasoby (AI-2)', () => {
  it('podpowiedź trafia do planu dopiero po kliknięciu „Dodaj”', async () => {
    const { api, suggestOffers } = apiWithAssistant(SUGGESTION, OFFERS)
    const createPlan = vi.spyOn(api, 'createPlan')
    renderApp('/plan/nowy?preset=ksero', api)

    fireEvent.click(await screen.findByRole('button', { name: 'Co jeszcze mogę zaoferować?' }))
    expect(await screen.findByText('Mijasz sklep po drodze.')).toBeInTheDocument()
    expect(suggestOffers).toHaveBeenCalledWith('u-tomek', 'Idę na ksero, potem na wydział', 'ksero', ['odbior'])
    expect(screen.queryByRole('checkbox', { name: 'Drobny zakup w zaakceptowanym sklepie' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Dodaj: Drobny zakup w zaakceptowanym sklepie' }))
    expect(screen.getByRole('checkbox', { name: 'Drobny zakup w zaakceptowanym sklepie' })).toBeChecked()
    expect(screen.queryByText('Mijasz sklep po drodze.')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Opublikuj plan' }))
    await screen.findByRole('heading', { level: 1, name: 'Idę na ksero, potem na wydział' })
    expect(createPlan.mock.calls[0][1].capabilityTags).toEqual(['odbior', 'zakup'])
  })

  it('„Pomiń” usuwa podpowiedź bez zmiany planu', async () => {
    const { api } = apiWithAssistant(SUGGESTION, OFFERS)
    renderApp('/plan/nowy?preset=ksero', api)
    fireEvent.click(await screen.findByRole('button', { name: 'Co jeszcze mogę zaoferować?' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Pomiń: Drobny zakup w zaakceptowanym sklepie' }))
    expect(screen.queryByText('Mijasz sklep po drodze.')).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Drobny zakup w zaakceptowanym sklepie' })).not.toBeInTheDocument()
  })
})

describe('Klient HTTP asystenta', () => {
  it('mapuje /api/ai/need-draft i pomija pola domyślne', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify({
          draft: {
            title: 'Wydruk',
            required_tags: ['wydruk'],
            allowed_modes: ['ALONG'],
            service_place_id: 'ksero',
            handover_place_id: null,
            earliest_at: '2026-12-06T10:00:00+01:00',
            deadline_at: '2026-12-06T11:30:00+01:00',
            service_minutes: 10,
            max_cost_grosz: 0,
          },
          filled_by: { required_tags: 'rules', service_place_id: 'llm', service_minutes: 'default', handover_place_id: 'rules' },
          source: 'llm',
          confirm_required: true,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    )
    const api = createHttpApi({ fetchImpl: fetchImpl as unknown as typeof fetch })
    const [result] = await api.suggestNeed!('u_julia', 'wydruk na ksero')
    expect(result.suggested).toEqual(['requiredTags', 'placeId'])
    expect(result.draft.placeId).toBe('ksero')
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/ai/need-draft')
    expect(new Headers(init.headers).get('X-Demo-User')).toBe('u_julia')
  })
})

describe('Wyjaśnienie wyniku (AI-3)', () => {
  it('na żądanie pokazuje streszczenie i mówi, czy to opis AI, czy silnika', async () => {
    const api = createFixtureApi({ delayMs: 0 })
    const explainPlan = vi.fn(async () => ({ text: 'Najlepsza paczka: 3 potrzeby, szacunkowo +6 min.', source: 'engine' as const }))
    renderApp('/plan/nowy?preset=ksero', { ...api, explainPlan } as StykApi)
    fireEvent.click(await screen.findByRole('button', { name: 'Opublikuj plan' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Wyjaśnij w skrócie' }))
    expect(await screen.findByText('W skrócie (opis silnika)')).toBeInTheDocument()
    expect(screen.getByText('Najlepsza paczka: 3 potrzeby, szacunkowo +6 min.')).toBeInTheDocument()
    expect(explainPlan).toHaveBeenCalledWith('u-tomek', expect.any(String), undefined)
  })
})

describe('Prawie pasuje (AI-4)', () => {
  it('pokazuje gospodarzowi osobną listę „wymaga uzgodnienia”, poza dopasowaniami', async () => {
    const api = createFixtureApi({ delayMs: 0 })
    const need: Need = {
      id: 'n-zakupy',
      requesterId: 'u-kasia',
      requesterName: 'Kasia',
      title: 'Kupić baterię AA',
      requiredTags: ['zakupy'],
      allowedModes: ['ALONG'],
      servicePlace: null,
      handoverPlace: null,
      earliestAt: tomorrowAt(10),
      deadlineAt: tomorrowAt(11),
      serviceMinutes: 2,
      estimatedCostGrosz: 0,
      status: 'OPEN',
      version: 1,
    }
    const reasons = ['Odbiór opłaconej rzeczy to nie zakup: ustalcie, kto płaci.']
    const listNearMisses = vi.fn(async () => [{ need, missingTags: ['zakupy'], similarTags: ['odbior'], reasons }])
    renderApp('/plan/nowy?preset=ksero', { ...api, listNearMisses } as StykApi)
    fireEvent.click(await screen.findByRole('button', { name: 'Opublikuj plan' }))

    const heading = await screen.findByRole('heading', { name: 'Prawie pasuje' })
    expect(heading).toBeInTheDocument()
    expect(screen.getByText('Kasia: Kupić baterię AA')).toBeInTheDocument()
    expect(screen.getByText('Wymaga uzgodnienia')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /Kupić baterię AA/ })).not.toBeInTheDocument()
    expect(listNearMisses).toHaveBeenCalledWith('u-tomek', expect.any(String))
  })
})

describe('Przełącznik asystenta AI (rada mentora)', () => {
  it('wyłączony w Ustawieniach ukrywa przyciski AI i nie wysyła zapytań; zapamiętuje wybór', async () => {
    window.localStorage.clear()
    const { api, suggestNeed } = apiWithAssistant(SUGGESTION, OFFERS)
    const { router } = renderApp('/ustawienia', api, 'u-julia')
    const toggle = screen.getByRole('checkbox', { name: 'Pokazuj podpowiedzi asystenta AI' })
    expect(toggle).toBeChecked()
    fireEvent.click(toggle)
    expect(toggle).not.toBeChecked()
    expect(window.localStorage.getItem('styk-ai-assist')).toBe('off')

    await router.navigate('/potrzeba/nowa')
    await screen.findByLabelText(/Czego potrzebujesz/)
    expect(screen.queryByRole('button', { name: 'Uzupełnij pola z opisu' })).not.toBeInTheDocument()
    expect(suggestNeed).not.toHaveBeenCalled()
    window.localStorage.clear()
  })
})

describe('Nawyki: „Znowu to samo?” (rada mentora)', () => {
  it('Start pokazuje skrót, a skrót otwiera formularz wypełniony jak ostatnio, bez wysyłania', async () => {
    const api = createFixtureApi({ delayMs: 0 })
    const places = await api.listPlaces()
    const last: Need = {
      id: 'n-wydruk',
      requesterId: 'u-julia',
      requesterName: 'Julia',
      title: 'Wydruk notatek na ksero',
      requiredTags: ['wydruk'],
      allowedModes: ['ALONG'],
      servicePlace: places.find((p) => p.id === 'ksero') ?? null,
      handoverPlace: null,
      earliestAt: tomorrowAt(23, 50),
      deadlineAt: tomorrowAt(23, 58),
      serviceMinutes: 3,
      estimatedCostGrosz: 0,
      status: 'OPEN',
      version: 1,
    }
    const listHabits = vi.fn(async () => [{ kind: 'need' as const, count: 3, need: last }])
    const suggestNeed = vi.fn(async () => [SUGGESTION])
    const createNeed = vi.spyOn(api, 'createNeed')
    renderApp('/', { ...api, listHabits, suggestNeed } as StykApi, 'u-julia')

    fireEvent.click(await screen.findByRole('link', { name: 'Znowu: Wydruk notatek na ksero (3× w 7 dni)' }))
    expect(await screen.findByText('Wypełniono jak ostatnio')).toBeInTheDocument()
    expect(screen.getByLabelText(/Czego potrzebujesz/)).toHaveValue('Wydruk notatek na ksero')
    expect(screen.getByRole('button', { name: 'wydruk' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Razem' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByLabelText('Gdzie (publiczny punkt)')).toHaveValue('ksero')
    expect(screen.getByLabelText('Ile to zajmie (min)')).toHaveValue(3)
    await new Promise((r) => setTimeout(r, 700))
    expect(suggestNeed).not.toHaveBeenCalled() // opis z nawyku nie odpala propozycji A/B/C
    expect(createNeed).not.toHaveBeenCalled()
    expect(listHabits).toHaveBeenCalledWith('u-julia')
  })
})
