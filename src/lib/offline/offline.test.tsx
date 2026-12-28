import 'fake-indexeddb/auto'
import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import type { InboxEntry, Item } from '../db'
import * as healthApi from '../../features/health/api'
import { useAddWater, useMealChecks, useWaterDays } from '../../features/health/hooks'
import * as inboxApi from '../../features/inbox/api'
import { inboxKey, useCreateInboxEntry } from '../../features/inbox/hooks'
import * as itemsApi from '../../features/items/api'
import { itemKeys, useCreateItem, useDeleteItem } from '../../features/items/hooks'
import * as studiesApi from '../../features/studies/api'
import { notebookKeys, useSavePage } from '../../features/studies/hooks'
import { renderApp } from '../../test/renderApp'
import { AuthContext, type AuthState } from '../auth'
import { createQueryClient } from '../queryClient'
import { insertOnce } from './actions'
import { isNetworkError } from './connection'
import { OfflineCache } from './OfflineCache'
import { applyCopy, forgetOthers, readCopy, saveCopy } from './storage'

vi.mock('../../features/items/api')
vi.mock('../../features/inbox/api')
vi.mock('../../features/health/api')
vi.mock('../../features/studies/api')
const items = vi.mocked(itemsApi)
const inbox = vi.mocked(inboxApi)
const health = vi.mocked(healthApi)
const studies = vi.mocked(studiesApi)

const NETWORK = { message: 'TypeError: Failed to fetch', code: '' }

function client() {
  const qc = createQueryClient()
  // É o que liga a volta da conexão ao envio da fila.
  qc.mount()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  )
  return { qc, wrapper }
}

const goOffline = () => act(() => onlineManager.setOnline(false))
const goOnline = () => act(() => onlineManager.setOnline(true))

beforeEach(() => {
  vi.resetAllMocks()
  items.fetchItems.mockResolvedValue([])
  items.fetchCompletions.mockResolvedValue([])
  inbox.fetchInbox.mockResolvedValue([])
})

afterEach(async () => {
  goOnline()
  await forgetOthers(null)
  await forgetOthers(null)
})

describe('fila de ações sem internet', () => {
  it('mostra na hora, fecha o formulário e envia na ordem quando a conexão volta', async () => {
    const { qc, wrapper } = client()
    qc.setQueryData(itemKeys.list(), [])
    goOffline()
    const { result } = renderHook(() => ({ create: useCreateItem(), remove: useDeleteItem() }), {
      wrapper,
    })

    await act(() => result.current.create.mutateAsync({ title: 'Comprar pão' }))
    const [created] = qc.getQueryData<Item[]>(itemKeys.list())!
    expect(created.title).toBe('Comprar pão')
    expect(result.current.create.isPending).toBe(false)
    await act(() => result.current.remove.mutateAsync(created.id))
    expect(qc.getQueryData(itemKeys.list())).toEqual([])
    expect(items.createItem).not.toHaveBeenCalled()

    const calls: string[] = []
    items.createItem.mockImplementation(async () => {
      calls.push('criar')
      return created
    })
    items.deleteItem.mockImplementation(async () => {
      calls.push('excluir')
    })
    goOnline()
    await waitFor(() => expect(calls).toEqual(['criar', 'excluir']))
    expect(items.createItem).toHaveBeenCalledWith({ id: created.id, title: 'Comprar pão' })
    expect(items.deleteItem).toHaveBeenCalledWith(created.id)
  })

  it('a fila sobrevive a fechar e abrir o app', async () => {
    const first = client()
    first.qc.setQueryData(inboxKey, [])
    goOffline()
    const { result, unmount } = renderHook(() => useCreateInboxEntry(), { wrapper: first.wrapper })
    act(() => result.current.mutate({ content: 'Ideia no metrô' }))
    await waitFor(() => expect(first.qc.getQueryData(inboxKey)).toHaveLength(1))
    await saveCopy('user-1', first.qc)
    unmount()
    first.qc.unmount()
    first.qc.clear()

    const second = client()
    applyCopy(second.qc, (await readCopy('user-1'))!)
    expect(second.qc.getQueryData<InboxEntry[]>(inboxKey)?.[0].content).toBe('Ideia no metrô')
    goOnline()
    await waitFor(() => expect(inbox.createInboxEntry).toHaveBeenCalledTimes(1))
    expect(inbox.createInboxEntry).toHaveBeenCalledWith({
      id: expect.any(String),
      content: 'Ideia no metrô',
    })
  })

  it('se a conexão cai no meio do envio, guarda em vez de perder', async () => {
    const { wrapper } = client()
    items.createItem.mockRejectedValueOnce(NETWORK)
    const { result } = renderHook(() => useCreateItem(), { wrapper })
    await act(() => result.current.mutateAsync({ title: 'No túnel' }))
    expect(onlineManager.isOnline()).toBe(false)

    items.createItem.mockResolvedValue({} as Item)
    // A nova tentativa espera um segundo antes de pausar.
    await new Promise((r) => setTimeout(r, 1100))
    goOnline()
    await waitFor(() => expect(items.createItem).toHaveBeenCalledTimes(2))
    const [[a], [b]] = items.createItem.mock.calls
    expect(a.id).toBe(b.id)
  })

  it('não repete a água quando não sabe se ela já foi somada', async () => {
    const { qc, wrapper } = client()
    const day = '2026-12-23'
    health.addWater.mockRejectedValue(NETWORK)
    const { result } = renderHook(() => useAddWater(), { wrapper })
    await act(() => result.current.mutateAsync({ day, deltaMl: 250, goalMl: 2000 }).catch(() => {}))
    await waitFor(() => expect(qc.isMutating()).toBe(0))
    goOnline()
    expect(health.addWater).toHaveBeenCalledTimes(1)
  })

  it('escrever muito no caderno sem internet vira um envio só', async () => {
    const { qc, wrapper } = client()
    qc.setQueryData(notebookKeys.page('p1'), { id: 'p1', title: 'Antes', content_text: '' })
    studies.updatePage.mockResolvedValue({ updated_at: '2026-12-23T10:00:00Z' } as never)
    goOffline()
    const { result } = renderHook(() => useSavePage('c1'), { wrapper })
    await act(() => result.current.mutateAsync({ id: 'p1', changes: { title: 'Crase' } }))
    await act(() => result.current.mutateAsync({ id: 'p1', changes: { content_text: 'a' } }))
    await act(() => result.current.mutateAsync({ id: 'p1', changes: { content_text: 'a + a' } }))
    expect(qc.getQueryData(notebookKeys.page('p1'))).toMatchObject({
      title: 'Crase',
      content_text: 'a + a',
    })
    goOnline()
    await waitFor(() => expect(studies.updatePage).toHaveBeenCalledTimes(1))
    expect(studies.updatePage).toHaveBeenCalledWith('p1', {
      title: 'Crase',
      content_text: 'a + a',
    })
  })

  it('uma criação que já tinha chegado ao banco conta como feita', async () => {
    const existing = vi.fn(async () => ({ data: { id: 'x' }, error: null }))
    const duplicate = Promise.resolve({ data: null, error: { code: '23505' } })
    await expect(insertOnce(duplicate, existing)).resolves.toEqual({ id: 'x' })
    const refused = Promise.resolve({ data: null, error: { code: '42501' } })
    await expect(insertOnce(refused, existing)).rejects.toEqual({ code: '42501' })
  })
})

describe('cópia no aparelho', () => {
  it('o que o banco confirmou sai da cópia na hora, para não ser reenviado ao recarregar', async () => {
    const { qc, wrapper: Client } = client()
    const auth = { loading: false, user: { id: 'user-1' } } as AuthState
    const wrapper = ({ children }: { children: ReactNode }) => (
      <AuthContext.Provider value={auth}>
        <Client>
          <OfflineCache>{children}</OfflineCache>
        </Client>
      </AuthContext.Provider>
    )
    let confirm: (saved: { updated_at: string }) => void = () => {}
    studies.updatePage.mockReturnValue(new Promise((resolve) => (confirm = resolve)))
    const { result } = renderHook(() => useSavePage('c1'), { wrapper })
    await waitFor(() => expect(result.current).not.toBeNull())

    act(() => void result.current.mutateAsync({ id: 'p1', changes: { content_text: 'antigo' } }))
    const unsent = async () => (await readCopy('user-1'))?.mutations.length
    // Se o app fechar no meio do envio, ele é refeito ao abrir.
    await waitFor(async () => expect(await unsent()).toBe(1), { timeout: 2000 })
    // Uma mudança qualquer já deixou a próxima cópia marcada para daqui a pouco.
    act(() => void qc.setQueryData(['outra'], 1))

    await act(async () => confirm({ updated_at: '2026-12-28T12:00:00Z' }))
    await waitFor(async () => expect(await unsent()).toBe(0), { timeout: 200, interval: 20 })
  })

  it('nunca guarda o que o PIN protege', async () => {
    const { qc } = client()
    qc.setQueryData(itemKeys.list(), [])
    qc.setQueryData(['finance', 'bills'], [{ name: 'Aluguel' }])
    qc.setQueryData(['doctors'], [{ doctor_name: 'Dra. Ana' }])
    qc.setQueryData(['diary', 'hoje'], 'segredo')
    await saveCopy('user-1', qc)
    const copy = (await readCopy('user-1'))!
    expect(copy.queries.map((q) => q.queryKey)).toEqual([itemKeys.list()])
  })

  it('ao trocar de conta apaga os dados, mas não o que falta enviar', async () => {
    const { qc, wrapper } = client()
    qc.setQueryData(inboxKey, [])
    await saveCopy('sem-fila', qc)
    goOffline()
    const { result } = renderHook(() => useCreateInboxEntry(), { wrapper })
    act(() => result.current.mutate({ content: 'Guardar' }))
    await waitFor(() => expect(qc.isMutating()).toBe(1))
    await saveCopy('com-fila', qc)

    await forgetOthers('outra')
    expect(await readCopy('sem-fila')).toBeNull()
    const kept = (await readCopy('com-fila'))!
    expect(kept.queries).toEqual([])
    expect(kept.mutations).toHaveLength(1)
    qc.clear()
    await saveCopy('com-fila', qc)
  })

  it('no dia seguinte sem internet, a semana nova abre com o que já se sabe', () => {
    const { qc, wrapper } = client()
    const check = { meal_id: 'm1', day: '2026-12-27', user_id: 'u', created_at: '' }
    qc.setQueryData(['diet', 'checks', '2026-12-21'], [check])
    goOffline()
    const { result } = renderHook(
      () => ({
        semana: useMealChecks('2026-12-28', '2027-01-03'),
        agua: useWaterDays('2026-12-28', '2027-01-03'),
      }),
      { wrapper },
    )
    expect(result.current.semana.data).toEqual([])
    // Nunca buscada: continua sem dados, sem inventar um zero.
    expect(result.current.agua.data).toBeUndefined()
  })
})

describe('telas sem internet', () => {
  it('avisa, conta as mudanças e mostra o que o banco recusou depois', async () => {
    const user = userEvent.setup()
    const { queryClient } = renderApp('/caixa-de-entrada')
    const status = screen.getByRole('status', { name: 'Conexão' })
    expect(status).toBeEmptyDOMElement()
    goOffline()
    expect(status).toHaveTextContent('Sem internet.')

    await user.click(screen.getByRole('button', { name: 'Anotar rapidinho' }))
    await user.type(captureText(), 'Ligar para a escola')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(status).toHaveTextContent('1 mudança guardada'))

    inbox.createInboxEntry.mockRejectedValue({ code: '42501', message: 'recusado' })
    goOnline()
    const alert = await screen.findByText('Ligar para a escola', { selector: '[role=alert] li' })
    expect(alert).toBeInTheDocument()
    expect(status).toBeEmptyDOMElement()
    queryClient.clear()
  })

  it('Financeiro explica que precisa de internet em vez de carregar para sempre', () => {
    onlineManager.setOnline(false)
    renderApp('/financeiro')
    expect(screen.getByRole('heading', { name: 'Financeiro' })).toBeInTheDocument()
    expect(screen.getByText(/Esta parte precisa de internet/)).toBeInTheDocument()
  })
})

function captureText() {
  return screen.getByRole('dialog').querySelector('textarea')!
}

it('separa falta de conexão de recusa do banco', () => {
  expect(isNetworkError(NETWORK)).toBe(true)
  expect(isNetworkError(new TypeError('Load failed'))).toBe(true)
  expect(isNetworkError({ code: '42501', message: 'permission denied' })).toBe(false)
  expect(isNetworkError(null)).toBe(false)
})
