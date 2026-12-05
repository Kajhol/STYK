import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { ApiProvider } from '../api/ApiContext.tsx'
import { createFixtureApi } from '../api/fixtureApi.ts'
import type { StykApi } from '../api/services.ts'
import { routes } from '../app/routes.tsx'

/** Renderuje całą aplikację na wskazanej trasie, z atrapą API bez opóźnień. */
export function renderApp(path = '/', api: StykApi = createFixtureApi({ delayMs: 0 })) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const utils = render(
    <ApiProvider api={api}>
      <RouterProvider router={router} />
    </ApiProvider>,
  )
  return { ...utils, router, api }
}
