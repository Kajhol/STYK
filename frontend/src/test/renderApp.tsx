import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { ApiProvider } from '../api/ApiContext.tsx'
import { createFixtureApi } from '../api/fixtureApi.ts'
import type { StykApi } from '../api/services.ts'
import { PreferencesProvider } from '../app/preferences.tsx'
import { routes } from '../app/routes.tsx'
import { SessionProvider } from '../app/session.tsx'

/** Renderuje całą aplikację na wskazanej trasie, z atrapą API bez opóźnień. */
export function renderApp(path = '/', api: StykApi = createFixtureApi({ delayMs: 0 }), userId = 'u-tomek') {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const utils = render(
    <PreferencesProvider>
      <ApiProvider api={api}>
        <SessionProvider initialUserId={userId}>
          <RouterProvider router={router} />
        </SessionProvider>
      </ApiProvider>
    </PreferencesProvider>,
  )
  return { ...utils, router, api }
}
