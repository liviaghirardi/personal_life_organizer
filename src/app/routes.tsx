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
          { index: true, handle: { title: 'Visão geral' }, element: <OverviewPage /> },
          {
            path: 'diario',
            handle: { title: 'Diário pessoal' },
            element: (
              <PinGate title="Diário pessoal">
                <NeedsConnection title="Diário pessoal" queryKey={['diary']}>
                  <DiaryPage />
                </NeedsConnection>
              </PinGate>
            ),
          },
          { path: 'agenda', handle: { title: 'Agenda e rotina' }, element: <AgendaPage /> },
          { path: 'estudos', handle: { title: 'Estudos e carreira' }, element: <StudiesPage /> },
          {
            path: 'estudos/concursos/:id',
            handle: { title: 'Concurso' },
            element: <ContestPage />,
          },
          {
            path: 'estudos/disciplinas/:id',
            handle: { title: 'Disciplina' },
            element: <CoursePage />,
          },
          {
            path: 'financeiro',
            handle: { title: 'Financeiro' },
            element: (
              <PinGate title="Financeiro">
                <NeedsConnection title="Financeiro" queryKey={['finance']}>
                  <Outlet />
                </NeedsConnection>
              </PinGate>
            ),
            children: [
              { index: true, element: <FinancePage /> },
              { path: 'bancos', handle: { title: 'Bancos' }, element: <AccountsPage /> },
              { path: 'cartoes', handle: { title: 'Cartões' }, element: <CardsPage /> },
              { path: 'contas', handle: { title: 'Contas' }, element: <BillsPage /> },
              { path: 'lancamentos', handle: { title: 'Lançamentos' }, element: <MovementsPage /> },
            ],
          },
          { path: 'saude', handle: { title: 'Saúde e autocuidado' }, element: <HealthPage /> },
          { path: 'projetos', handle: { title: 'Projetos pessoais' }, element: <ProjectsPage /> },
          { path: 'projetos/:id', handle: { title: 'Projeto' }, element: <ProjectPage /> },
          { path: 'biblioteca', handle: { title: 'Biblioteca' }, element: <LibraryPage /> },
          { path: 'biblioteca/:id', handle: { title: 'Livro' }, element: <BookPage /> },
          { path: 'metas', handle: { title: 'Metas e objetivos' }, element: <GoalsPage /> },
          {
            path: 'metas/conquistas',
            handle: { title: 'Conquistas' },
            element: <AchievementsPage />,
          },
          { path: 'metas/:id', handle: { title: 'Detalhes da meta' }, element: <GoalPage /> },
          { path: 'habitos', handle: { title: 'Hábitos' }, element: <HabitsPage /> },
          { path: 'revisao', handle: { title: 'Revisão semanal' }, element: <ReviewPage /> },
          { path: 'compras', handle: { title: 'Lista de compras' }, element: <ShoppingPage /> },
          {
            path: 'caixa-de-entrada',
            handle: { title: 'Caixa de entrada' },
            element: <InboxPage />,
          },
          { path: 'configuracoes', handle: { title: 'Configurações' }, element: <SettingsPage /> },
          {
            path: 'configuracoes/google-agenda',
            handle: { title: 'Google Agenda' },
            element: <GoogleReturnPage />,
          },
          { path: 'mais', handle: { title: 'Mais' }, element: <MorePage /> },
          { path: '*', handle: { title: 'Página não encontrada' }, element: <NotFoundPage /> },
        ],
      },
    ],
  },
]
