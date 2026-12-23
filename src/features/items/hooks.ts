import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Item, ItemChanges, ItemCompletion, NewItem } from '../../lib/db'
import * as api from './api'
import type { DateRange, ItemsFilter } from './api'

export const itemKeys = {
  all: ['items'] as const,
  lists: ['items', 'list'] as const,
  list: (filter: ItemsFilter = {}) => ['items', 'list', filter] as const,
  completionsAll: ['item_completions'] as const,
  completions: (range: DateRange) => ['item_completions', range] as const,
}

/**
 * Contas do Financeiro são itens da agenda: concluir paga a conta, e excluir
 * ou mudar o item mexe na conta. (Chave literal para não importar o módulo
 * do Financeiro, que já importa este.)
 */
const financeKey = ['finance'] as const

// ------------------------------------------------------------------- consultas

export function useItems(filter: ItemsFilter = {}) {
  return useQuery({ queryKey: itemKeys.list(filter), queryFn: () => api.fetchItems(filter) })
}

/** Conclusões de um período, para saber o que já foi feito em cada dia. */
export function useCompletions(range: DateRange) {
  return useQuery({
    queryKey: itemKeys.completions(range),
    queryFn: () => api.fetchCompletions(range),
  })
}

// ------------------------------------------------------------------- utilitários do cache

type Snapshot<T> = [readonly unknown[], T | undefined][]

/** Aplica uma mudança em todas as listas de itens em cache e guarda o estado anterior. */
async function patchItemLists(qc: QueryClient, patch: (items: Item[]) => Item[]) {
  // Só as listas de itens: outras consultas sob "items" (ex.: prazos) têm outro formato.
  await qc.cancelQueries({ queryKey: itemKeys.lists })
  const snapshot: Snapshot<Item[]> = qc.getQueriesData<Item[]>({ queryKey: itemKeys.lists })
  qc.setQueriesData<Item[]>({ queryKey: itemKeys.lists }, (old) => (old ? patch(old) : old))
  return snapshot
}

function restore<T>(qc: QueryClient, snapshot: Snapshot<T> | undefined) {
  snapshot?.forEach(([key, data]) => qc.setQueryData(key, data))
}

// ------------------------------------------------------------------- itens

export function useCreateItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (item: NewItem) => api.createItem(item),
    onSettled: () => qc.invalidateQueries({ queryKey: itemKeys.all }),
  })
}

export function useUpdateItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: ItemChanges }) =>
      api.updateItem(id, changes),
    onMutate: ({ id, changes }) =>
      patchItemLists(qc, (items) => items.map((it) => (it.id === id ? { ...it, ...changes } : it))),
    onError: (_err, _vars, snapshot) => restore(qc, snapshot),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: itemKeys.all })
      qc.invalidateQueries({ queryKey: financeKey })
    },
  })
}

export function useDeleteItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteItem(id),
    onMutate: (id) => patchItemLists(qc, (items) => items.filter((it) => it.id !== id)),
    onError: (_err, _id, snapshot) => restore(qc, snapshot),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: itemKeys.all })
      qc.invalidateQueries({ queryKey: itemKeys.completionsAll })
      qc.invalidateQueries({ queryKey: financeKey })
    },
  })
}

// ------------------------------------------------------------------- marcar como feito

export type ToggleCompletionVars = {
  itemId: string
  occurrenceDate: string
  /** true = marcar como feito; false = desmarcar. */
  done: boolean
}

/** Marca ou desmarca uma ocorrência, com atualização otimista. */
export function useToggleCompletion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ itemId, occurrenceDate, done }: ToggleCompletionVars) =>
      done
        ? api.completeOccurrence(itemId, occurrenceDate)
        : api.uncompleteOccurrence(itemId, occurrenceDate),
    onMutate: async ({ itemId, occurrenceDate, done }) => {
      await qc.cancelQueries({ queryKey: itemKeys.completionsAll })
      const snapshot: Snapshot<ItemCompletion[]> = qc.getQueriesData<ItemCompletion[]>({
        queryKey: itemKeys.completionsAll,
      })
      for (const [key, list] of snapshot) {
        const range = key[1] as DateRange
        if (!list || occurrenceDate < range.from || occurrenceDate > range.to) continue
        const without = list.filter(
          (c) => !(c.item_id === itemId && c.occurrence_date === occurrenceDate),
        )
        qc.setQueryData<ItemCompletion[]>(
          key,
          done ? [...without, optimisticCompletion(itemId, occurrenceDate)] : without,
        )
      }
      return snapshot
    },
    onError: (_err, _vars, snapshot) => restore(qc, snapshot),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: itemKeys.completionsAll })
      qc.invalidateQueries({ queryKey: financeKey })
    },
  })
}

function optimisticCompletion(itemId: string, occurrenceDate: string): ItemCompletion {
  return {
    id: `otimista-${itemId}-${occurrenceDate}`,
    item_id: itemId,
    occurrence_date: occurrenceDate,
    user_id: '',
    completed_at: new Date().toISOString(),
  }
}
