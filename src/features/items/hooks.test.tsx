import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { Item, ItemCompletion } from '../../lib/db'
import { createQueryClient } from '../../lib/queryClient'
import * as api from './api'
import {
  itemKeys,
  useCompletions,
  useCreateItem,
  useDeleteItem,
  useItems,
  useToggleCompletion,
  useUpdateItem,
} from './hooks'

vi.mock('./api')
const mocked = vi.mocked(api)

function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    id: 'item-1',
    user_id: 'user-1',
    kind: 'tarefa',
    area: 'geral',
    title: 'Revisar crase',
    notes: null,
    date: '2026-12-21',
    start_time: null,
    end_time: null,
    rrule: null,
    reminder_minutes: null,
    extra_reminder_minutes: null,
    is_priority: false,
    archived_at: null,
    created_at: '2026-12-20T12:00:00Z',
    updated_at: '2026-12-20T12:00:00Z',
    ...overrides,
  }
}

function completion(itemId: string, date: string): ItemCompletion {
  return {
    id: `c-${itemId}-${date}`,
    item_id: itemId,
    occurrence_date: date,
    user_id: 'user-1',
    completed_at: '2026-12-20T12:00:00Z',
  }
}

/** Promessa controlada pelo teste, para ver o estado antes da resposta do servidor. */
function deferred<T>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function setup() {
  const qc = createQueryClient()
  qc.setDefaultOptions({ queries: { retry: false, staleTime: Infinity } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  )
  return { qc, wrapper }
}

const week = { from: '2026-12-21', to: '2026-12-27' }

beforeEach(() => vi.resetAllMocks())

describe('useItems', () => {
  it('lista os itens do filtro', async () => {
    mocked.fetchItems.mockResolvedValue([makeItem()])
    const { wrapper } = setup()
    const { result } = renderHook(() => useItems({ area: 'estudos' }), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toHaveLength(1)
    expect(mocked.fetchItems).toHaveBeenCalledWith({ area: 'estudos' })
  })
})

describe('useCreateItem', () => {
  it('cria e atualiza as listas', async () => {
    mocked.fetchItems.mockResolvedValueOnce([])
    const { wrapper } = setup()
    const list = renderHook(() => useItems(), { wrapper })
    await waitFor(() => expect(list.result.current.data).toEqual([]))

    const created = makeItem({ id: 'novo', title: 'Novo' })
    mocked.createItem.mockResolvedValue(created)
    mocked.fetchItems.mockResolvedValueOnce([created])
    const { result } = renderHook(() => useCreateItem(), { wrapper })
    await act(() => result.current.mutateAsync({ title: 'Novo' }))

    await waitFor(() => expect(list.result.current.data).toEqual([created]))
  })
})

describe('useUpdateItem', () => {
  it('mostra a mudança antes da resposta do servidor', async () => {
    const { qc, wrapper } = setup()
    qc.setQueryData(itemKeys.list(), [makeItem()])
    const server = deferred<Item>()
    mocked.updateItem.mockReturnValue(server.promise)
    mocked.fetchItems.mockResolvedValue([makeItem({ title: 'Crase revisada' })])

    const { result } = renderHook(() => useUpdateItem(), { wrapper })
    act(() => result.current.mutate({ id: 'item-1', changes: { title: 'Crase revisada' } }))

    await waitFor(() =>
      expect(qc.getQueryData<Item[]>(itemKeys.list())?.[0].title).toBe('Crase revisada'),
    )
    server.resolve(makeItem({ title: 'Crase revisada' }))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
  })

  it('desfaz a mudança se o servidor recusar', async () => {
    const { qc, wrapper } = setup()
    qc.setQueryData(itemKeys.list(), [makeItem()])
    mocked.updateItem.mockRejectedValue(new Error('offline'))
    mocked.fetchItems.mockResolvedValue([makeItem()])

    const { result } = renderHook(() => useUpdateItem(), { wrapper })
    act(() => result.current.mutate({ id: 'item-1', changes: { title: 'Outro' } }))

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(qc.getQueryData<Item[]>(itemKeys.list())?.[0].title).toBe('Revisar crase')
  })
})

describe('useDeleteItem', () => {
  it('some da lista na hora e volta se der erro', async () => {
    const { qc, wrapper } = setup()
    qc.setQueryData(itemKeys.list(), [makeItem()])
    const server = deferred<void>()
    mocked.deleteItem.mockReturnValue(server.promise)
    mocked.fetchItems.mockResolvedValue([makeItem()])

    const { result } = renderHook(() => useDeleteItem(), { wrapper })
    act(() => result.current.mutate('item-1'))
    await waitFor(() => expect(qc.getQueryData<Item[]>(itemKeys.list())).toEqual([]))

    server.reject(new Error('offline'))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(qc.getQueryData<Item[]>(itemKeys.list())).toHaveLength(1)
  })
})

describe('useToggleCompletion', () => {
  it('marca como feito na hora, antes da resposta do servidor', async () => {
    mocked.fetchCompletions.mockResolvedValue([])
    const { wrapper } = setup()
    const completions = renderHook(() => useCompletions(week), { wrapper })
    await waitFor(() => expect(completions.result.current.isSuccess).toBe(true))

    const server = deferred<void>()
    mocked.completeOccurrence.mockReturnValue(server.promise)
    const { result } = renderHook(() => useToggleCompletion(), { wrapper })
    act(() => result.current.mutate({ itemId: 'item-1', occurrenceDate: '2026-12-22', done: true }))

    await waitFor(() =>
      expect(completions.result.current.data).toEqual([
        expect.objectContaining({ item_id: 'item-1', occurrence_date: '2026-12-22' }),
      ]),
    )
    expect(mocked.completeOccurrence).toHaveBeenCalledWith('item-1', '2026-12-22')
  })

  it('concluir um dia não conclui os outros', async () => {
    mocked.fetchCompletions.mockResolvedValue([completion('item-1', '2026-12-21')])
    const { wrapper } = setup()
    const completions = renderHook(() => useCompletions(week), { wrapper })
    await waitFor(() => expect(completions.result.current.isSuccess).toBe(true))

    mocked.uncompleteOccurrence.mockReturnValue(new Promise(() => {}))
    const { result } = renderHook(() => useToggleCompletion(), { wrapper })
    act(() =>
      result.current.mutate({ itemId: 'item-1', occurrenceDate: '2026-12-22', done: false }),
    )

    await waitFor(() => expect(result.current.isPending).toBe(true))
    expect(completions.result.current.data).toEqual([completion('item-1', '2026-12-21')])
  })

  it('desmarca e volta a marcar se o servidor recusar', async () => {
    mocked.fetchCompletions.mockResolvedValue([completion('item-1', '2026-12-22')])
    const { qc, wrapper } = setup()
    const completions = renderHook(() => useCompletions(week), { wrapper })
    await waitFor(() => expect(completions.result.current.isSuccess).toBe(true))

    const server = deferred<void>()
    mocked.uncompleteOccurrence.mockReturnValue(server.promise)
    const { result } = renderHook(() => useToggleCompletion(), { wrapper })
    act(() =>
      result.current.mutate({ itemId: 'item-1', occurrenceDate: '2026-12-22', done: false }),
    )
    await waitFor(() => expect(qc.getQueryData(itemKeys.completions(week))).toEqual([]))

    server.reject(new Error('offline'))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(qc.getQueryData(itemKeys.completions(week))).toEqual([
      completion('item-1', '2026-12-22'),
    ])
  })

  it('não mexe em períodos que não contêm o dia', async () => {
    const { qc, wrapper } = setup()
    const other = { from: '2027-01-01', to: '2027-01-07' }
    qc.setQueryData(itemKeys.completions(other), [])
    mocked.completeOccurrence.mockReturnValue(new Promise(() => {}))

    const { result } = renderHook(() => useToggleCompletion(), { wrapper })
    act(() => result.current.mutate({ itemId: 'item-1', occurrenceDate: '2026-12-22', done: true }))
    await waitFor(() => expect(result.current.isPending).toBe(true))
    expect(qc.getQueryData(itemKeys.completions(other))).toEqual([])
  })
})
