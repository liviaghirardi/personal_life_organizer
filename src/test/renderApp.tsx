import type { Session } from '@supabase/supabase-js'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from '../app/routes'
import { AuthContext, type AuthState } from '../lib/auth'

export const fakeSession = {
  access_token: 'token',
  user: {
    id: 'user-1',
    email: 'livia@example.com',
    user_metadata: { full_name: 'Lívia Exemplo' },
  },
} as unknown as Session

/** Renderiza o app numa rota, com uma sessão falsa (ou nenhuma). */
export function renderApp(path: string, auth: Partial<AuthState> = {}) {
  const session = 'session' in auth ? (auth.session ?? null) : fakeSession
  const value: AuthState = {
    loading: false,
    session,
    user: session?.user ?? null,
    signInWithGoogle: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    ...auth,
  }
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <AuthContext.Provider value={value}>
      <RouterProvider router={router} />
    </AuthContext.Provider>,
  )
  return { router, auth: value }
}
