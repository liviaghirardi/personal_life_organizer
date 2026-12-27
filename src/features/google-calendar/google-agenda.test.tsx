import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as settingsApi from '../settings/api'
import * as api from './api'

vi.mock('./api', async (original) => {
  const { GoogleError } = await original<typeof import('./api')>()
  return {
    GoogleError,
    fetchStatus: vi.fn(),
    startConnection: vi.fn(),
    finishConnection: vi.fn(),
    disconnect: vi.fn(),
    goTo: vi.fn(),
  }
})
vi.mock('../settings/api')
vi.mock('../items/api')
vi.mock('../inbox/api')
const mocked = vi.mocked(api)

const off = { connected: false, needs_reconnect: false, pending: false, synced_at: null }
const on = { ...off, connected: true, synced_at: '2027-01-18T12:00:00Z' }

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(settingsApi).fetchProfile.mockRejectedValue(new Error('x'))
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  mocked.fetchStatus.mockResolvedValue(off)
})

const card = () => screen.findByRole('region', { name: 'Google Agenda' })

describe('Google Agenda', () => {
  it('conecta pela tela do Google', async () => {
    const user = userEvent.setup()
    mocked.startConnection.mockResolvedValue('https://accounts.google.com/x')
    renderApp('/configuracoes')
    await user.click(
      await within(await card()).findByRole('button', { name: 'Conectar o Google Agenda' }),
    )
    await waitFor(() =>
      expect(mocked.goTo.mock.calls[0]?.[0]).toBe('https://accounts.google.com/x'),
    )
  })

  it('explica quando não dá para começar', async () => {
    const user = userEvent.setup()
    mocked.startConnection.mockRejectedValue(new api.GoogleError('configuracao'))
    renderApp('/configuracoes')
    await user.click(
      await within(await card()).findByRole('button', { name: 'Conectar o Google Agenda' }),
    )
    expect(await screen.findByText(/ainda não foi configurada/)).toBeInTheDocument()
    expect(mocked.goTo).not.toHaveBeenCalled()
  })

  it('na volta do Google, termina a conexão e tira o código do endereço', async () => {
    mocked.finishConnection.mockResolvedValue()
    const { router } = renderApp('/configuracoes/google-agenda?code=c1&state=s1')
    expect(await screen.findByText(/Google Agenda conectado/)).toBeInTheDocument()
    expect(mocked.finishConnection).toHaveBeenCalledExactlyOnceWith('c1', 's1')
    expect(router.state.location.pathname + router.state.location.search).toBe('/configuracoes')
  })

  it('se a pessoa desistir no Google, nada é conectado', async () => {
    renderApp('/configuracoes/google-agenda?error=access_denied&state=s1')
    expect(await screen.findByText('Tudo bem, nada foi conectado.')).toBeInTheDocument()
    expect(mocked.finishConnection).not.toHaveBeenCalled()
  })

  it('pede a permissão que faltou marcar', async () => {
    mocked.finishConnection.mockRejectedValue(new api.GoogleError('permissao'))
    renderApp('/configuracoes/google-agenda?code=c1&state=s1')
    expect(await screen.findByText(/deixe marcada a permissão/)).toBeInTheDocument()
  })

  it('desliga com confirmação', async () => {
    const user = userEvent.setup()
    mocked.fetchStatus.mockResolvedValue(on)
    mocked.disconnect.mockResolvedValue({ calendarDeleted: true })
    renderApp('/configuracoes')
    expect(await within(await card()).findByText(/Último envio em/)).toBeInTheDocument()
    await user.click(within(await card()).getByRole('button', { name: 'Desligar' }))
    expect(mocked.disconnect).not.toHaveBeenCalled()
    mocked.fetchStatus.mockResolvedValue(off)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desligar' }))
    expect(await screen.findByText('Google Agenda desligado.')).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: 'Conectar o Google Agenda' }),
    ).toBeInTheDocument()
  })

  it('se o Google recusar o acesso, oferece conectar de novo', async () => {
    mocked.fetchStatus.mockResolvedValue({ ...on, needs_reconnect: true, pending: true })
    renderApp('/configuracoes')
    expect(
      await within(await card()).findByRole('button', { name: 'Conectar de novo' }),
    ).toBeInTheDocument()
  })
})
