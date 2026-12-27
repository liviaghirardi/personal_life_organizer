import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Profile } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as settingsApi from '../settings/api'
import * as api from './api'
import { forgetPushDevice } from './push'

vi.mock('../google-calendar/api')
vi.mock('./api')
vi.mock('../settings/api')
vi.mock('../items/api')
vi.mock('../inbox/api')
const mocked = vi.mocked(api)

const profile = {
  id: 'user-1',
  display_name: 'Lívia',
  avatar_path: null,
  avatar_url: null,
  theme: 'claro',
  notify_reminders: true,
  notify_daily_summary: false,
  created_at: '',
  updated_at: '',
} satisfies Profile

const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc'

/** Um navegador com push, com ou sem inscrição e permissão. */
function browser({
  permission = 'default',
  answer = 'granted',
  subscribed = false,
}: {
  permission?: NotificationPermission
  answer?: NotificationPermission
  subscribed?: boolean
} = {}) {
  let current: PushSubscription | null = null
  const subscription = {
    endpoint: ENDPOINT,
    toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'k', auth: 'a' } }),
    unsubscribe: vi.fn(async () => {
      current = null
      return true
    }),
  } as unknown as PushSubscription
  if (subscribed) current = subscription
  const pushManager = {
    getSubscription: async () => current,
    subscribe: vi.fn(async () => (current = subscription)),
  }
  const notification = {
    permission,
    requestPermission: vi.fn(async () => (notification.permission = answer)),
  }
  vi.stubGlobal('Notification', notification)
  vi.stubGlobal('PushManager', class {})
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { getRegistration: async () => ({ pushManager }) },
  })
  return { notification, pushManager, subscription }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(settingsApi).fetchProfile.mockResolvedValue(profile)
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  vi.mocked(itemsApi).fetchCompletions.mockResolvedValue([])
  mocked.saveDevice.mockResolvedValue()
  mocked.deleteDevice.mockResolvedValue()
})

afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'serviceWorker')
})

describe('notificações neste aparelho', () => {
  it('só pede a permissão quando a pessoa toca em ligar', async () => {
    const user = userEvent.setup()
    const { notification } = browser()
    renderApp('/configuracoes')
    const button = await screen.findByRole('button', { name: 'Ligar neste aparelho' })
    expect(notification.requestPermission).not.toHaveBeenCalled()
    expect(mocked.saveDevice).not.toHaveBeenCalled()
    await user.click(button)
    expect(await screen.findByText('Ligadas neste aparelho.')).toBeInTheDocument()
    expect(mocked.saveDevice).toHaveBeenCalledWith(
      { endpoint: ENDPOINT, p256dh: 'k', auth: 'a' },
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    )
  })

  it('se a pessoa bloquear, explica como liberar', async () => {
    const user = userEvent.setup()
    const { pushManager } = browser({ answer: 'denied' })
    renderApp('/configuracoes')
    await user.click(await screen.findByRole('button', { name: 'Ligar neste aparelho' }))
    expect(await screen.findByText(/Bloqueadas neste aparelho/)).toBeInTheDocument()
    expect(pushManager.subscribe).not.toHaveBeenCalled()
  })

  it('se não salvar, desfaz a inscrição e avisa', async () => {
    const user = userEvent.setup()
    const { subscription } = browser()
    mocked.saveDevice.mockRejectedValue(new Error('x'))
    renderApp('/configuracoes')
    await user.click(await screen.findByRole('button', { name: 'Ligar neste aparelho' }))
    expect(await screen.findByText(/Não deu para ligar as notificações/)).toBeInTheDocument()
    expect(subscription.unsubscribe).toHaveBeenCalled()
    expect(screen.getByText('Desligadas neste aparelho.')).toBeInTheDocument()
  })

  it('ao abrir o app, renova a inscrição; e dá para desligar', async () => {
    const user = userEvent.setup()
    const { subscription } = browser({ permission: 'granted', subscribed: true })
    renderApp('/configuracoes')
    const off = await screen.findByRole('button', { name: 'Desligar neste aparelho' })
    expect(mocked.saveDevice).toHaveBeenCalledTimes(1)
    await user.click(off)
    expect(await screen.findByText('Desligadas neste aparelho.')).toBeInTheDocument()
    expect(subscription.unsubscribe).toHaveBeenCalled()
    expect(mocked.deleteDevice).toHaveBeenCalledWith(ENDPOINT)
  })

  it('sem suporte no navegador, diz isso', async () => {
    renderApp('/configuracoes')
    expect(await screen.findByText('Este navegador não recebe notificações.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /neste aparelho/ })).not.toBeInTheDocument()
  })

  it('ao sair da conta, o aparelho para de receber mesmo sem internet', async () => {
    const { subscription } = browser({ permission: 'granted', subscribed: true })
    mocked.deleteDevice.mockRejectedValue(new Error('sem rede'))
    await forgetPushDevice()
    expect(subscription.unsubscribe).toHaveBeenCalled()
  })
})

describe('convite ao escolher um lembrete', () => {
  it('aparece só com lembrete escolhido e some depois de ligar', async () => {
    const user = userEvent.setup()
    browser()
    renderApp('/agenda')
    await user.click(await screen.findByRole('button', { name: 'Novo' }))
    const hint = /Quer receber este lembrete/
    expect(screen.queryByText(hint)).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Lembrete', { selector: 'select' }), '10')
    expect(await screen.findByText(hint)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ligar notificações' }))
    await waitFor(() => expect(screen.queryByText(hint)).not.toBeInTheDocument())
    expect(mocked.saveDevice).toHaveBeenCalled()
  })

  it('o tipo Lembrete já vem avisando na hora', async () => {
    const user = userEvent.setup()
    browser({ permission: 'granted', subscribed: true })
    renderApp('/agenda')
    await user.click(await screen.findByRole('button', { name: 'Novo' }))
    await user.click(screen.getByRole('radio', { name: 'Lembrete' }))
    expect(screen.getByLabelText('Lembrete', { selector: 'select' })).toHaveValue('0')
    expect(screen.queryByText(/Quer receber este lembrete/)).not.toBeInTheDocument()
  })
})
