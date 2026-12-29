import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { supabase } from '../../lib/supabase'
import { renderApp } from '../../test/renderApp'

const details = {
  authorization_id: 'a1',
  redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
  client: { id: 'c1', name: 'Claude', uri: '', logo_uri: '' },
  user: { id: 'user-1', email: 'luna@example.com' },
  scope: 'openid',
}
const oauth = {
  getAuthorizationDetails: vi.fn(),
  approveAuthorization: vi.fn(),
  denyAuthorization: vi.fn(),
}
const assign = vi.fn()

beforeEach(() => {
  vi.resetAllMocks()
  Object.assign(supabase.auth, { oauth })
  vi.stubGlobal('location', { ...window.location, assign })
  oauth.getAuthorizationDetails.mockResolvedValue({ data: details, error: null })
})
afterEach(() => vi.unstubAllGlobals())

describe('permitir o acesso de um aplicativo', () => {
  it('mostra quem pede e volta para ele depois do sim', async () => {
    const back = 'https://claude.ai/api/mcp/auth_callback?code=x'
    oauth.approveAuthorization.mockResolvedValue({ data: { redirect_url: back }, error: null })
    renderApp('/oauth/consent?authorization_id=a1')

    expect(
      await screen.findByRole('heading', { name: 'Permitir que Claude use seu LUNÉ?' }),
    ).toBeInTheDocument()
    expect(screen.getByText('claude.ai')).toBeInTheDocument()
    expect(screen.getByText(/luna@example.com/)).toBeInTheDocument()
    expect(assign).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Permitir' }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith(back))
    expect(oauth.denyAuthorization).not.toHaveBeenCalled()
  })

  it('recusa sem permitir', async () => {
    const back = 'https://claude.ai/api/mcp/auth_callback?error=access_denied'
    oauth.denyAuthorization.mockResolvedValue({ data: { redirect_url: back }, error: null })
    renderApp('/oauth/consent?authorization_id=a1')
    await userEvent.click(await screen.findByRole('button', { name: 'Recusar' }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith(back))
    expect(oauth.approveAuthorization).not.toHaveBeenCalled()
  })

  it('avisa quando o pedido venceu', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({ data: null, error: new Error('404') })
    renderApp('/oauth/consent?authorization_id=velho')
    expect(await screen.findByText('Este pedido não vale mais')).toBeInTheDocument()
  })

  it('sem sessão, passa pelo login e lembra o pedido', () => {
    const { router } = renderApp('/oauth/consent?authorization_id=a1', { session: null })
    expect(router.state.location.search).toBe(
      `?voltar=${encodeURIComponent('/oauth/consent?authorization_id=a1')}`,
    )
  })
})
