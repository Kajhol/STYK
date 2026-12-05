import type { RouteObject } from 'react-router'
import { AppShell } from './AppShell.tsx'
import { FusionDetail } from '../screens/FusionDetail.tsx'
import { Fusions } from '../screens/Fusions.tsx'
import { NeedRadar } from '../screens/NeedRadar.tsx'
import { NewNeed } from '../screens/NewNeed.tsx'
import { NewPlan } from '../screens/NewPlan.tsx'
import { NextFusion } from '../screens/NextFusion.tsx'
import { NotFound } from '../screens/NotFound.tsx'
import { PlanRadar } from '../screens/PlanRadar.tsx'
import { Radar } from '../screens/Radar.tsx'
import { Settings } from '../screens/Settings.tsx'
import { Start } from '../screens/Start.tsx'
import { UiKit } from '../screens/UiKit.tsx'

/** Pięć widoków P0 (docs/FUSION_Concept.md §8): Start, Dodawanie, Fusion Radar, Szczegóły fuzji, Kolejna fuzja. */
export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <Start /> },
      { path: 'plan/nowy', element: <NewPlan /> },
      { path: 'potrzeba/nowa', element: <NewNeed /> },
      { path: 'radar', element: <Radar /> },
      { path: 'radar/plan/:id', element: <PlanRadar /> },
      { path: 'radar/potrzeba/:id', element: <NeedRadar /> },
      { path: 'fuzje', element: <Fusions /> },
      { path: 'fuzje/:id', element: <FusionDetail /> },
      { path: 'kolejna', element: <NextFusion /> },
      { path: 'ustawienia', element: <Settings /> },
      { path: 'ui', element: <UiKit /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]
