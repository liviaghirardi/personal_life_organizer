import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../test/renderApp'
import * as financeApi from '../finance/api'
import * as healthApi from '../health/api'
import * as inboxApi from '../inbox/api'
import * as settingsApi from '../settings/api'
import { hasPin, lock, setPin } from './pin'

vi.mock('../google-calendar/api')
vi.mock('../finance/api')
vi.mock('../health/api')
vi.mock('../inbox/api')
vi.mock('../settings/api')

const USER = 'user-1'

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  lock()
  for (const api of [financeApi, healthApi]) {
    for (const [name, fn] of Object.entries(api)) {
      if (name.startsWith('fetch')) vi.mocked(fn as () => Promise<unknown>).mockResolvedValue([])
    }
  }
  vi.mocked(healthApi).fetchDietSettings.mockResolvedValue(null)
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
  vi.mocked(settingsApi).fetchProfile.mockRejectedValue(new Error('sem perfil'))
})
afterEach(() => vi.useRealTimers())

const locked = (name: string) => screen.findByRole('region', { name })

describe('seções com PIN', () => {
  it('sem PIN, abre direto', async () => {
    renderApp('/financeiro')
    expect(await screen.findByText('Seu dinheiro, sem sustos')).toBeInTheDocument()
  })

  it('pede o PIN no Financeiro sem buscar os dados, e abre com o certo', async () => {
    const user = userEvent.setup()
    await setPin(USER, '2580')
    lock()
    renderApp('/financeiro')
    const card = await locked('Financeiro')
    expect(financeApi.fetchTransactions).not.toHaveBeenCalled()
    await user.type(within(card).getByLabelText('PIN'), '9999{Enter}')
    expect(await within(card).findByText('Esse não é o PIN. Tente de novo.')).toBeInTheDocument()
    await user.type(within(card).getByLabelText('PIN'), '2580{Enter}')
    expect(await screen.findByText('Seu dinheiro, sem sustos')).toBeInTheDocument()
    expect(financeApi.fetchTransactions).toHaveBeenCalled()
  })

  it('em Saúde, fecha só Médicos', async () => {
    await setPin(USER, '2580')
    lock()
    renderApp('/saude')
    expect(within(await locked('Médicos')).getByLabelText('PIN')).toBeInTheDocument()
    expect(screen.getByText('Cuidar de você, um dia de cada vez')).toBeInTheDocument()
    expect(healthApi.fetchDoctors).not.toHaveBeenCalled()
  })

  it('pede o PIN no Diário', async () => {
    await setPin(USER, '2580')
    lock()
    renderApp('/diario')
    expect(within(await locked('Diário pessoal')).getByLabelText('PIN')).toBeInTheDocument()
  })

  it('volta a pedir depois de 5 minutos sem uso', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    await setPin(USER, '2580')
    renderApp('/diario')
    expect(screen.queryByLabelText('PIN')).not.toBeInTheDocument()
    act(() => vi.setSystemTime(Date.now() + 4 * 60_000))
    fireEvent.pointerDown(document.body)
    act(() => vi.setSystemTime(Date.now() + 4 * 60_000))
    fireEvent(document, new Event('visibilitychange'))
    expect(screen.queryByLabelText('PIN')).not.toBeInTheDocument()
    act(() => vi.setSystemTime(Date.now() + 60_000))
    fireEvent(document, new Event('visibilitychange'))
    expect(await screen.findByLabelText('PIN')).toBeInTheDocument()
  })

  it('esqueci o PIN: sai da conta e só então tira o PIN', async () => {
    const user = userEvent.setup()
    await setPin(USER, '2580')
    lock()
    const signOut = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(undefined)
    renderApp('/financeiro', { signOut })
    await user.click(await screen.findByRole('button', { name: 'Esqueci o PIN' }))
    await user.click(screen.getByRole('button', { name: 'Sair e tirar o PIN' }))
    expect(await screen.findByText('Não deu para sair agora. Tente de novo.')).toBeInTheDocument()
    expect(hasPin(USER)).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Sair e tirar o PIN' }))
    await waitFor(() => expect(hasPin(USER)).toBe(false))
  })
})

describe('PIN nas configurações', () => {
  it('cria, troca pedindo o atual e tira', async () => {
    const user = userEvent.setup()
    renderApp('/configuracoes')
    const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const fill = async (label: RegExp, value: string) => {
      const input = within(screen.getByRole('dialog')).getByLabelText(label)
      await user.clear(input)
      await user.type(input, value)
    }
    const submit = (name: string) =>
      user.click(within(screen.getByRole('dialog')).getByRole('button', { name }))

    await user.click(await screen.findByRole('button', { name: 'Criar PIN' }))
    await fill(/^Novo PIN/, '2580')
    await fill(/^Repita/, '2581')
    await submit('Criar PIN')
    expect(screen.getByText('Os dois PINs estão diferentes.')).toBeInTheDocument()
    await fill(/^Repita/, '2580')
    await submit('Criar PIN')
    await closed()
    expect(hasPin(USER)).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Trocar PIN' }))
    await fill(/^PIN atual/, '1357')
    await fill(/^Novo PIN/, '7391')
    await fill(/^Repita/, '7391')
    await submit('Trocar PIN')
    expect(await screen.findByText('Esse não é o PIN. Tente de novo.')).toBeInTheDocument()
    await fill(/^PIN atual/, '2580')
    await submit('Trocar PIN')
    await closed()

    await user.click(screen.getByRole('button', { name: 'Tirar PIN' }))
    await fill(/^PIN atual/, '7391')
    await submit('Tirar PIN')
    await closed()
    expect(hasPin(USER)).toBe(false)
  })
})
