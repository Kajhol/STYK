import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { ApiProvider } from './api/ApiContext.tsx'
import { createApi } from './api/createApi.ts'
import { PreferencesProvider } from './app/preferences.tsx'
import { routes } from './app/routes.tsx'
import { getActiveUserId, SessionProvider } from './app/session.tsx'
import './styles/base.css'

// Domyślnie prawdziwe HTTP API (backend); VITE_API_MODE=fixture włącza atrapę bez backendu (3.8).
const api = createApi(getActiveUserId)
const router = createBrowserRouter(routes)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PreferencesProvider>
      <ApiProvider api={api}>
        <SessionProvider initialUserId={api.demo ? 'u-tomek' : 'u_tomek'}>
          <RouterProvider router={router} />
        </SessionProvider>
      </ApiProvider>
    </PreferencesProvider>
  </StrictMode>,
)
