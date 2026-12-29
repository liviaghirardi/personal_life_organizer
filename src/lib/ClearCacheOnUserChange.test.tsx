import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { fakeSession } from '../test/renderApp'
import { AuthContext, type AuthState } from './auth'
import { ClearCacheOnUserChange } from './ClearCacheOnUserChange'
import { createQueryClient } from './queryClient'

function ui(qc: ReturnType<typeof createQueryClient>, session: AuthState['session']) {
  const value: AuthState = {
    loading: false,
    session,
    user: session?.user ?? null,
    signInError: null,
    signInWithGoogle: vi.fn(),
    signOut: vi.fn(),
  }
  return (
    <QueryClientProvider client={qc}>
      <AuthContext.Provider value={value}>
        <ClearCacheOnUserChange />
      </AuthContext.Provider>
    </QueryClientProvider>
  )
}

describe('ClearCacheOnUserChange', () => {
  it('mantém o cache enquanto a mesma pessoa está logada', () => {
    const qc = createQueryClient()
    const { rerender } = render(ui(qc, fakeSession))
    qc.setQueryData(['items'], ['dado'])
    rerender(ui(qc, fakeSession))
    expect(qc.getQueryData(['items'])).toEqual(['dado'])
  })

  it('limpa o cache ao sair da conta', () => {
    const qc = createQueryClient()
    const { rerender } = render(ui(qc, fakeSession))
    qc.setQueryData(['items'], ['dado'])
    rerender(ui(qc, null))
    expect(qc.getQueryData(['items'])).toBeUndefined()
  })
})
