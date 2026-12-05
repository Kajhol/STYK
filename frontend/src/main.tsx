import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { ApiProvider } from './api/ApiContext.tsx'
import { createFixtureApi } from './api/fixtureApi.ts'
import { routes } from './app/routes.tsx'
import { SessionProvider } from './app/session.tsx'
import './styles/base.css'
// Warstwa „glass” na końcu: nadpisuje powierzchnie komponentów (tło, ramki, rozmycie).
import './styles/glass.css'

// Teraz atrapa na fixtures. Po tasku 1.4: createHttpApi() wg contract/.
const api = createFixtureApi()
const router = createBrowserRouter(routes)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ApiProvider api={api}>
      <SessionProvider>
        <RouterProvider router={router} />
      </SessionProvider>
    </ApiProvider>
  </StrictMode>,
)
