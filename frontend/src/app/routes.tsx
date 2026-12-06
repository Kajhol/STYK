import { Navigate } from 'react-router'
import type { RouteObject } from 'react-router'
import { AppShell } from './AppShell.tsx'
import { FusionDetail } from '../screens/FusionDetail.tsx'
import { Fusions, FusionsIndex } from '../screens/Fusions.tsx'
import { NeedRadar } from '../screens/NeedRadar.tsx'
import { NewNeed } from '../screens/NewNeed.tsx'
import { NewPlan } from '../screens/NewPlan.tsx'
import { NewProject } from '../screens/NewProject.tsx'
import { NextFusion } from '../screens/NextFusion.tsx'
import { NotFound } from '../screens/NotFound.tsx'
import { PlanRadar } from '../screens/PlanRadar.tsx'
import { ProjectDetail } from '../screens/ProjectDetail.tsx'
import { Projects } from '../screens/Projects.tsx'
import { Radar } from '../screens/Radar.tsx'
import { Settings } from '../screens/Settings.tsx'
import { Start } from '../screens/Start.tsx'
import { UiKit } from '../screens/UiKit.tsx'

/** Pięć widoków P0 (§8) + Projekty (P1, §3.4) + Ustawienia dostępności (3.7 / T14). */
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
      // Fuzje: dwa ekrany trybów (Razem i Po drodze); /fuzje otwiera ten, w którym coś czeka na decyzję.
      { path: 'fuzje', element: <FusionsIndex /> },
      { path: 'fuzje/razem', element: <Fusions mode="TOGETHER" /> },
      { path: 'fuzje/po-drodze', element: <Fusions mode="ALONG" /> },
      { path: 'fuzje/:id', element: <FusionDetail /> },
      { path: 'powtorka', element: <NextFusion /> },
      // Stary adres z wcześniejszych wersji i nagrań demo prowadzi na Powtórkę.
      { path: 'kolejna', element: <Navigate to="/powtorka" replace /> },
      { path: 'projekty', element: <Projects /> },
      { path: 'projekty/nowy', element: <NewProject /> },
      { path: 'projekty/:id', element: <ProjectDetail /> },
      { path: 'ustawienia', element: <Settings /> },
      { path: 'ui', element: <UiKit /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]
