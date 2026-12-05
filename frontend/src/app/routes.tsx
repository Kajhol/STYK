import type { RouteObject } from 'react-router'
import { AppShell } from './AppShell.tsx'
import { AddIntent } from '../screens/AddIntent.tsx'
import { Mine } from '../screens/Mine.tsx'
import { NotFound } from '../screens/NotFound.tsx'
import { OpportunityDetail } from '../screens/OpportunityDetail.tsx'
import { Opportunities } from '../screens/Opportunities.tsx'
import { Potential } from '../screens/Potential.tsx'
import { Settings } from '../screens/Settings.tsx'
import { Start } from '../screens/Start.tsx'
import { Today } from '../screens/Today.tsx'
import { UiKit } from '../screens/UiKit.tsx'

export const routes: RouteObject[] = [
  { path: '/start', element: <Start /> },
  {
    element: <AppShell />,
    children: [
      { index: true, element: <Today /> },
      { path: 'dodaj/:kind', element: <AddIntent /> },
      { path: 'mozliwosci', element: <Opportunities /> },
      { path: 'mozliwosci/:id', element: <OpportunityDetail /> },
      { path: 'potencjal', element: <Potential /> },
      { path: 'moje', element: <Mine /> },
      { path: 'ustawienia', element: <Settings /> },
      { path: 'ui', element: <UiKit /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]
