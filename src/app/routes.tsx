import { Outlet, type RouteObject } from 'react-router'
import { NeedsConnection } from '../ui/NeedsConnection'
import { LoginPage } from '../features/auth/LoginPage'
import { PinGate } from '../features/pin/PinGate'
import { AppLayout } from './AppLayout'
import { lazyPage } from './lazyPage'
import { MorePage, NotFoundPage } from './pages'
import { OverviewPage } from '../features/overview/OverviewPage'
import { RequireAuth } from './RequireAuth'
import { ScreenError } from './ScreenError'

export const routes: RouteObject[] = [
  { path: '/entrar', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    errorElement: <ScreenError />,
    children: [
      {
        // Fora do layout: é uma pergunta de outro aplicativo, não uma tela do LUNÉ.
        path: '/oauth/consent',
        ...lazyPage(() => import('../features/connector/ConsentPage'), 'ConsentPage'),
      },
      {
        element: <AppLayout />,
        children: [
          {
            index: true,
            handle: { title: 'Visão geral' },
            Component: OverviewPage,
          },
          {
            path: 'diario',
            handle: { title: 'Diário pessoal' },
            element: (
              <PinGate title="Diário pessoal">
                <NeedsConnection title="Diário pessoal" queryKey={['diary']}>
                  <Outlet />
                </NeedsConnection>
              </PinGate>
            ),
            children: [
              {
                index: true,
                ...lazyPage(() => import('../features/diary/DiaryPage'), 'DiaryPage'),
              },
            ],
          },
          {
            path: 'agenda',
            handle: { title: 'Agenda e rotina' },
            ...lazyPage(() => import('../features/agenda/AgendaPage'), 'AgendaPage'),
          },
          {
            path: 'estudos',
            handle: { title: 'Estudos e carreira' },
            ...lazyPage(() => import('../features/studies/StudiesPage'), 'StudiesPage'),
          },
          {
            path: 'estudos/cronograma',
            handle: { title: 'Cronograma' },
            ...lazyPage(() => import('../features/studies/SchedulePage'), 'SchedulePage'),
          },
          {
            path: 'estudos/concursos/:id',
            handle: { title: 'Concurso' },
            ...lazyPage(() => import('../features/studies/ContestPage'), 'ContestPage'),
          },
          {
            path: 'estudos/disciplinas/:id',
            handle: { title: 'Disciplina' },
            ...lazyPage(() => import('../features/studies/CoursePage'), 'CoursePage'),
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
              {
                index: true,
                ...lazyPage(() => import('../features/finance/FinancePage'), 'FinancePage'),
              },
              {
                path: 'bancos',
                handle: { title: 'Bancos' },
                ...lazyPage(() => import('../features/finance/AccountsPage'), 'AccountsPage'),
              },
              {
                path: 'cartoes',
                handle: { title: 'Cartões' },
                ...lazyPage(() => import('../features/finance/CardsPage'), 'CardsPage'),
              },
              {
                path: 'contas',
                handle: { title: 'Contas' },
                ...lazyPage(() => import('../features/finance/BillsPage'), 'BillsPage'),
              },
              {
                path: 'lancamentos',
                handle: { title: 'Lançamentos' },
                ...lazyPage(() => import('../features/finance/MovementsPage'), 'MovementsPage'),
              },
            ],
          },
          {
            path: 'saude',
            handle: { title: 'Saúde e autocuidado' },
            ...lazyPage(() => import('../features/health/HealthPage'), 'HealthPage'),
          },
          {
            path: 'projetos',
            handle: { title: 'Projetos pessoais' },
            ...lazyPage(() => import('../features/projects/ProjectsPage'), 'ProjectsPage'),
          },
          {
            path: 'projetos/:id',
            handle: { title: 'Projeto' },
            ...lazyPage(() => import('../features/projects/ProjectPage'), 'ProjectPage'),
          },
          {
            path: 'biblioteca',
            handle: { title: 'Biblioteca' },
            ...lazyPage(() => import('../features/library/LibraryPage'), 'LibraryPage'),
          },
          {
            path: 'biblioteca/:id',
            handle: { title: 'Livro' },
            ...lazyPage(() => import('../features/library/BookPage'), 'BookPage'),
          },
          {
            path: 'metas',
            handle: { title: 'Metas e objetivos' },
            ...lazyPage(() => import('../features/goals/GoalsPage'), 'GoalsPage'),
          },
          {
            path: 'metas/conquistas',
            handle: { title: 'Conquistas' },
            ...lazyPage(
              () => import('../features/achievements/AchievementsPage'),
              'AchievementsPage',
            ),
          },
          {
            path: 'metas/:id',
            handle: { title: 'Detalhes da meta' },
            ...lazyPage(() => import('../features/goals/GoalPage'), 'GoalPage'),
          },
          {
            path: 'habitos',
            handle: { title: 'Hábitos' },
            ...lazyPage(() => import('../features/habits/HabitsPage'), 'HabitsPage'),
          },
          {
            path: 'revisao',
            handle: { title: 'Revisão semanal' },
            ...lazyPage(() => import('../features/review/ReviewPage'), 'ReviewPage'),
          },
          {
            path: 'compras',
            handle: { title: 'Lista de compras' },
            ...lazyPage(() => import('../features/shopping/ShoppingPage'), 'ShoppingPage'),
          },
          {
            path: 'caixa-de-entrada',
            handle: { title: 'Caixa de entrada' },
            ...lazyPage(() => import('../features/inbox/InboxPage'), 'InboxPage'),
          },
          {
            path: 'configuracoes',
            handle: { title: 'Configurações' },
            ...lazyPage(() => import('../features/settings/SettingsPage'), 'SettingsPage'),
          },
          {
            path: 'configuracoes/google-agenda',
            handle: { title: 'Google Agenda' },
            ...lazyPage(
              () => import('../features/google-calendar/GoogleReturnPage'),
              'GoogleReturnPage',
            ),
          },
          {
            // Catálogo de componentes: fora do menu, para quem desenvolve.
            path: 'ui',
            handle: { title: 'Componentes' },
            ...lazyPage(() => import('../ui/ComponentsPage'), 'ComponentsPage'),
          },
          { path: 'mais', handle: { title: 'Mais' }, element: <MorePage /> },
          { path: '*', handle: { title: 'Página não encontrada' }, element: <NotFoundPage /> },
        ],
      },
    ],
  },
]
