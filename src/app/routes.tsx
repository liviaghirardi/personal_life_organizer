import { Outlet, type RouteObject } from 'react-router'
import { AgendaPage } from '../features/agenda/AgendaPage'
import { LoginPage } from '../features/auth/LoginPage'
import { AccountsPage } from '../features/finance/AccountsPage'
import { BillsPage } from '../features/finance/BillsPage'
import { CardsPage } from '../features/finance/CardsPage'
import { FinancePage } from '../features/finance/FinancePage'
import { MovementsPage } from '../features/finance/MovementsPage'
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
import { modules } from './modules'
import { ModulePlaceholder, MorePage, NotFoundPage } from './pages'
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
          ...modules
            .filter(
              (m) =>
                ![
                  '/',
                  '/agenda',
                  '/estudos',
                  '/financeiro',
                  '/saude',
                  '/projetos',
                  '/biblioteca',
                ].includes(m.path),
            )
            .map((m) => ({
              path: m.path.slice(1),
              element:
                m.path === '/diario' ? (
                  <PinGate title={m.label}>
                    <ModulePlaceholder title={m.label} />
                  </PinGate>
                ) : (
                  <ModulePlaceholder title={m.label} />
                ),
            })),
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
          { path: 'habitos', element: <HabitsPage /> },
          { path: 'revisao', element: <ReviewPage /> },
          { path: 'compras', element: <ShoppingPage /> },
          { path: 'caixa-de-entrada', element: <InboxPage /> },
          { path: 'configuracoes', element: <SettingsPage /> },
          { path: 'mais', element: <MorePage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]
