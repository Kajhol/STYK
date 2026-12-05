import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { ApiProvider } from './api/ApiContext.tsx'
import { createFixtureApi } from './api/fixtureApi.ts'
import { PreferencesProvider } from './app/preferences.tsx'
import { routes } from './app/routes.tsx'
import { SessionProvider } from './app/session.tsx'
import './styles/base.css'

// Teraz atrapa na fixtures. Po tasku 1.4: createHttpApi() wg contract/.
const api = createFixtureApi()
const router = createBrowserRouter(routes)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PreferencesProvider>
      <ApiProvider api={api}>
        <SessionProvider>
          <RouterProvider router={router} />
        </SessionProvider>
      </ApiProvider>
    </PreferencesProvider>
  </StrictMode>,
)
