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
    fetchCalendars: vi.fn(),
    fetchEvents: vi.fn(),
    showCalendar: vi.fn(),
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

const off = {
  connected: false,
  needs_reconnect: false,
  pending: false,
  synced_at: null,
  can_read: false,
  read_at: null,
}
const on = { ...off, connected: true, synced_at: '2027-01-18T12:00:00Z' }

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(settingsApi).fetchProfile.mockRejectedValue(new Error('x'))
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  mocked.fetchStatus.mockResolvedValue(off)
  mocked.fetchCalendars.mockResolvedValue([])
  mocked.fetchEvents.mockResolvedValue([])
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

  it('quem já envia vê como permitir a leitura', async () => {
    const user = userEvent.setup()
    mocked.fetchStatus.mockResolvedValue(on)
    mocked.startConnection.mockResolvedValue('https://accounts.google.com/x')
    renderApp('/configuracoes')
    const region = within(await card())
    expect(await region.findByText(/falta permitir a leitura/)).toBeInTheDocument()
    expect(region.getByRole('button', { name: 'Desligar' })).toBeInTheDocument()
    await user.click(region.getByRole('button', { name: 'Permitir a leitura' }))
    await waitFor(() => expect(mocked.goTo).toHaveBeenCalled())
  })

  it('escolhe quais agendas do Google aparecem', async () => {
    const user = userEvent.setup()
    mocked.fetchStatus.mockResolvedValue({ ...on, can_read: true, read_at: on.synced_at })
    mocked.fetchCalendars.mockResolvedValue([calendar])
    mocked.showCalendar.mockResolvedValue()
    renderApp('/configuracoes')
    const box = await within(await card()).findByRole('checkbox', { name: 'Família' })
    expect(box).toBeChecked()
    mocked.fetchCalendars.mockResolvedValue([{ ...calendar, visible: false }])
    await user.click(box)
    expect(mocked.showCalendar).toHaveBeenCalledExactlyOnceWith('c1', false)
    // Na hora, sem esperar o banco.
    expect(box).not.toBeChecked()
    await waitFor(() => expect(mocked.fetchCalendars).toHaveBeenCalledTimes(2))
    expect(box).not.toBeChecked()

    mocked.showCalendar.mockRejectedValue(new Error('x'))
    await user.click(box)
    expect(await screen.findByText(/Não deu para salvar agora/)).toBeInTheDocument()
    await waitFor(() => expect(box).not.toBeChecked())
    expect(screen.queryByRole('button', { name: 'Permitir a leitura' })).not.toBeInTheDocument()
  })
})

const calendar = {
  user_id: 'u',
  calendar_id: 'c1',
  name: 'Família',
  color: '#aa3366',
  visible: true,
}

describe('compromissos do Google nas telas', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    // Quarta-feira, 23/12/2026, 10h.
    vi.setSystemTime(new Date(2026, 11, 23, 10, 0))
    vi.mocked(itemsApi).fetchCompletions.mockResolvedValue([])
    mocked.fetchCalendars.mockResolvedValue([calendar])
    const base = { user_id: 'u', calendar_id: 'c1', starts_on: '2026-12-23', ends_on: '2026-12-23' }
    mocked.fetchEvents.mockResolvedValue([
      {
        ...base,
        event_id: 'e1',
        title: 'Almoço em família',
        start_time: '12:00:00',
        end_time: '14:00:00',
        link: 'https://www.google.com/calendar/event?eid=1',
      },
      { ...base, event_id: 'e2', title: 'Recesso', start_time: null, end_time: null, link: null },
    ])
  })
  afterEach(() => vi.useRealTimers())

  it('na agenda, ficam no dia e abrem no Google', async () => {
    renderApp('/agenda')
    const link = await screen.findByRole('link', { name: /Almoço em família/ })
    expect(link).toHaveAccessibleName(
      'Almoço em família, 12h–14h, Google, agenda Família (abre em outra aba)',
    )
    expect(link).toHaveAttribute('href', 'https://www.google.com/calendar/event?eid=1')
    const day = within(screen.getByRole('region', { name: /quarta, 23 de dezembro/ }))
    expect(day.getByText('Almoço em família')).toBeInTheDocument()
    expect(day.getByText('Recesso')).toBeInTheDocument()
  })

  it('no "Hoje", entram por horário e não viram algo a concluir', async () => {
    renderApp('/')
    const today = within(await screen.findByRole('region', { name: 'Hoje' }))
    await today.findByText('Recesso')
    const rows = today.getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Dia todoRecessoGoogle · Família')
    expect(rows[1]).toHaveTextContent('12:00Almoço em família')
    expect(rows[1]).toHaveTextContent('Google · Família · até 14:00')
    expect(today.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.getByText(/É 1 compromisso/)).toBeInTheDocument()
  })

  it('se o Google falhar, a agenda continua funcionando', async () => {
    mocked.fetchEvents.mockRejectedValue(new Error('x'))
    renderApp('/agenda')
    expect(await screen.findByText(/compromissos do Google não carregaram/)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: /quarta, 23 de dezembro/ })).toBeInTheDocument()
  })
})
