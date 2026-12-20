import type { RouteObject } from 'react-router'
import { LoginPage } from '../features/auth/LoginPage'
import { InboxPage } from '../features/inbox/InboxPage'
import { OverviewPage } from '../features/overview/OverviewPage'
import { AppLayout } from './AppLayout'
import { modules, settingsModule } from './modules'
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
          ...[...modules, settingsModule]
            .filter((m) => m.path !== '/')
            .map((m) => ({
              path: m.path.slice(1),
              element: <ModulePlaceholder title={m.label} />,
            })),
          { path: 'caixa-de-entrada', element: <InboxPage /> },
          { path: 'mais', element: <MorePage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]
