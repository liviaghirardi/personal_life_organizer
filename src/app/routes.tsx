import type { RouteObject } from 'react-router'
import { LoginPage } from '../features/auth/LoginPage'
import { AppLayout } from './AppLayout'
import { modules, settingsModule } from './modules'
import { HomePage, ModulePlaceholder, MorePage, NotFoundPage } from './pages'
import { RequireAuth } from './RequireAuth'

export const routes: RouteObject[] = [
  { path: '/entrar', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <HomePage /> },
          ...[...modules, settingsModule]
            .filter((m) => m.path !== '/')
            .map((m) => ({
              path: m.path.slice(1),
              element: <ModulePlaceholder title={m.label} />,
            })),
          { path: 'mais', element: <MorePage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]
