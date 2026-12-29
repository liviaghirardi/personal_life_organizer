import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { act, render, screen } from '@testing-library/react'
import { useAuth } from './auth'
import { AuthProvider } from './AuthProvider'
import { SESSION_KEY } from './storedSession'
import { supabase } from './supabase'

type Listener = (event: AuthChangeEvent, session: Session | null) => void
let emit: Listener

vi.mock('./supabase', () => ({ supabase: { auth: {} } }))

const stored = { access_token: 'vencido', refresh_token: 'r', user: { id: 'user-1' } }

function Who() {
  const { loading, user, signInError } = useAuth()
  return (
    <>
      <p>{loading ? 'abrindo' : (user?.id ?? 'ninguém')}</p>
      <p>{signInError}</p>
    </>
  )
}

beforeEach(() => {
  localStorage.clear()
  Object.assign(supabase.auth, {
    initialize: vi.fn().mockResolvedValue({ error: null }),
    getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
    onAuthStateChange: vi.fn((cb: Listener) => {
      emit = cb
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    }),
  })
})

describe('sessão sem internet', () => {
  it('com o acesso vencido, continua dentro enquanto a sessão estiver guardada', async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(stored))
    render(
      <AuthProvider>
        <Who />
      </AuthProvider>,
    )
    expect(await screen.findByText('user-1')).toBeInTheDocument()
    act(() => emit('INITIAL_SESSION', null))
    expect(screen.getByText('user-1')).toBeInTheDocument()
    act(() => emit('SIGNED_OUT', null))
    expect(screen.getByText('ninguém')).toBeInTheDocument()
  })

  it('sem sessão guardada, vai para o login', async () => {
    render(
      <AuthProvider>
        <Who />
      </AuthProvider>,
    )
    expect(await screen.findByText('ninguém')).toBeInTheDocument()
  })
})

it('guarda o motivo quando a volta do Google falha', async () => {
  const error = { message: '', details: { error: 'access_denied', code: 'unspecified_code' } }
  Object.assign(supabase.auth, { initialize: vi.fn().mockResolvedValue({ error }) })
  render(
    <AuthProvider>
      <Who />
    </AuthProvider>,
  )
  expect(await screen.findByText('access_denied')).toBeInTheDocument()
})

it('com a sessão guardada, um erro no endereço não é do login', async () => {
  // Por exemplo, a volta do Google Agenda quando a pessoa não autoriza.
  localStorage.setItem(SESSION_KEY, JSON.stringify(stored))
  const error = { message: '', details: { error: 'access_denied', code: 'unspecified_code' } }
  Object.assign(supabase.auth, { initialize: vi.fn().mockResolvedValue({ error }) })
  render(
    <AuthProvider>
      <Who />
    </AuthProvider>,
  )
  expect(await screen.findByText('user-1')).toBeInTheDocument()
  expect(screen.queryByText('access_denied')).not.toBeInTheDocument()
})
