import { Outlet, type RouteObject } from 'react-router'
import { AchievementsPage } from '../features/achievements/AchievementsPage'
import { AgendaPage } from '../features/agenda/AgendaPage'
import { LoginPage } from '../features/auth/LoginPage'
import { DiaryPage } from '../features/diary/DiaryPage'
import { AccountsPage } from '../features/finance/AccountsPage'
import { BillsPage } from '../features/finance/BillsPage'
import { CardsPage } from '../features/finance/CardsPage'
import { FinancePage } from '../features/finance/FinancePage'
import { MovementsPage } from '../features/finance/MovementsPage'
import { GoalPage } from '../features/goals/GoalPage'
import { GoalsPage } from '../features/goals/GoalsPage'
import { GoogleReturnPage } from '../features/google-calendar/GoogleReturnPage'
import { HabitsPage } from '../features/habits/HabitsPage'
import { HealthPage } from '../features/health/HealthPage'
import { BookPage } from '../features/library/BookPage'
import { LibraryPage } from '../features/library/LibraryPage'
import { ContestPage } from '../features/studies/ContestPage'
import { CoursePage } from '../features/studies/CoursePage'
import { StudiesPage } from '../features/studies/StudiesPage'
import { InboxPage } from '../features/inbox/InboxPage'
import { OverviewPage } from '../features/overview/OverviewPage'
import { PinGate } from '../features/pin/PinGate'
import { ProjectPage } from '../features/projects/ProjectPage'
import { ProjectsPage } from '../features/projects/ProjectsPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { ReviewPage } from '../features/review/ReviewPage'
import { ShoppingPage } from '../features/shopping/ShoppingPage'
import { NeedsConnection } from '../ui/NeedsConnection'
import { AppLayout } from './AppLayout'
import { MorePage, NotFoundPage } from './pages'
import { RequireAuth } from './RequireAuth'

export const routes: RouteObject[] = [
  { path: '/entrar', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <OverviewPage /> },
          {
            path: 'diario',
            element: (
              <PinGate title="Diário pessoal">
                <NeedsConnection title="Diário pessoal" queryKey={['diary']}>
                  <DiaryPage />
                </NeedsConnection>
              </PinGate>
            ),
          },
          { path: 'agenda', element: <AgendaPage /> },
          { path: 'estudos', element: <StudiesPage /> },
          { path: 'estudos/concursos/:id', element: <ContestPage /> },
          { path: 'estudos/disciplinas/:id', element: <CoursePage /> },
          {
            path: 'financeiro',
            element: (
              <PinGate title="Financeiro">
                <NeedsConnection title="Financeiro" queryKey={['finance']}>
                  <Outlet />
                </NeedsConnection>
              </PinGate>
            ),
            children: [
              { index: true, element: <FinancePage /> },
              { path: 'bancos', element: <AccountsPage /> },
              { path: 'cartoes', element: <CardsPage /> },
              { path: 'contas', element: <BillsPage /> },
              { path: 'lancamentos', element: <MovementsPage /> },
            ],
          },
          { path: 'saude', element: <HealthPage /> },
          { path: 'projetos', element: <ProjectsPage /> },
          { path: 'projetos/:id', element: <ProjectPage /> },
          { path: 'biblioteca', element: <LibraryPage /> },
          { path: 'biblioteca/:id', element: <BookPage /> },
          { path: 'metas', element: <GoalsPage /> },
          { path: 'metas/conquistas', element: <AchievementsPage /> },
          { path: 'metas/:id', element: <GoalPage /> },
          { path: 'habitos', element: <HabitsPage /> },
          { path: 'revisao', element: <ReviewPage /> },
          { path: 'compras', element: <ShoppingPage /> },
          { path: 'caixa-de-entrada', element: <InboxPage /> },
          { path: 'configuracoes', element: <SettingsPage /> },
          { path: 'configuracoes/google-agenda', element: <GoogleReturnPage /> },
          { path: 'mais', element: <MorePage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]
