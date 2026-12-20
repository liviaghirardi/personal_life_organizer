import type { RouteObject } from 'react-router'
import { AppLayout } from './AppLayout'
import { modules, settingsModule } from './modules'
import { ModulePlaceholder, MorePage, NotFoundPage } from './pages'

export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    children: [
      ...[...modules, settingsModule].map((m) =>
        m.path === '/'
          ? { index: true, element: <ModulePlaceholder title={m.label} /> }
          : { path: m.path.slice(1), element: <ModulePlaceholder title={m.label} /> },
      ),
      { path: 'mais', element: <MorePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
