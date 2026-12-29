import type { Session } from '@supabase/supabase-js'
import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter, type RouteObject, RouterProvider } from 'react-router'
import { routes } from '../app/routes'
import { AuthContext, type AuthState } from '../lib/auth'
import { createQueryClient } from '../lib/queryClient'

export const fakeSession = {
  access_token: 'token',
  user: {
    id: 'user-1',
    email: 'livia@example.com',
    user_metadata: { full_name: 'Lívia Exemplo' },
  },
} as unknown as Session

/** Baixa as telas antes, para os testes não dependerem do carregamento sob demanda. */
async function loaded(list: RouteObject[]): Promise<RouteObject[]> {
  return Promise.all(
    list.map(async ({ lazy, ...route }) => ({
      ...route,
      ...(typeof lazy === 'function' ? await lazy() : {}),
      ...(route.children ? { children: await loaded(route.children) } : {}),
    })),
  ) as Promise<RouteObject[]>
}

const loadedRoutes = await loaded(routes)

/** Renderiza o app numa rota, com uma sessão falsa (ou nenhuma). */
export function renderApp(path: string, auth: Partial<AuthState> = {}) {
  const session = 'session' in auth ? (auth.session ?? null) : fakeSession
  const value: AuthState = {
    loading: false,
    session,
    user: session?.user ?? null,
    signInError: null,
    signInWithGoogle: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    ...auth,
  }
  const router = createMemoryRouter(loadedRoutes, { initialEntries: [path] })
  const queryClient = createQueryClient()
  queryClient.setDefaultOptions({ queries: { retry: false }, mutations: { retry: false } })
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={value}>
        <RouterProvider router={router} />
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return { router, auth: value, queryClient }
}
