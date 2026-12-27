import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Item, ItemChanges, ItemCompletion, NewItem } from '../../lib/db'
import { newId, offlineAction, useOfflineAction } from '../../lib/offline/actions'
import { offlineSeed } from '../../lib/offline/seed'
import * as api from './api'
import type { DateRange, ItemsFilter } from './api'

export const itemKeys = {
  all: ['items'] as const,
  lists: ['items', 'list'] as const,
  list: (filter: ItemsFilter = {}) => ['items', 'list', filter] as const,
  /** Projetos: as tarefas com data são itens da agenda. */
  projects: ['items', 'projects'] as const,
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
  const qc = useQueryClient()
  return useQuery({
    queryKey: itemKeys.completions(range),
    queryFn: () => api.fetchCompletions(range),
    ...offlineSeed<ItemCompletion>(
      qc,
      itemKeys.completionsAll,
      (c) => c.occurrence_date >= range.from && c.occurrence_date <= range.to,
      (c) => `${c.item_id} ${c.occurrence_date}`,
    ),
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

/** O item como o banco vai devolver, para aparecer antes da resposta. */
function optimisticItem(item: NewItem): Item {
  const now = new Date().toISOString()
  return {
    id: item.id ?? newId(),
    user_id: '',
    kind: item.kind ?? 'tarefa',
    area: item.area ?? 'geral',
    title: item.title,
    notes: item.notes ?? null,
    date: item.date ?? null,
    start_time: item.start_time ?? null,
    end_time: item.end_time ?? null,
    rrule: item.rrule ?? null,
    reminder_minutes: item.reminder_minutes ?? null,
    extra_reminder_minutes: item.extra_reminder_minutes ?? null,
    is_priority: item.is_priority ?? false,
    archived_at: item.archived_at ?? null,
    created_at: now,
    updated_at: now,
  }
}

const createItem = offlineAction('items.create', {
  run: (item: NewItem) => api.createItem(item),
  label: (item) => item.title,
  onMutate: async (item, { client: qc }) => {
    await qc.cancelQueries({ queryKey: itemKeys.lists })
    const created = optimisticItem(item)
    const snapshot: Snapshot<Item[]> = qc.getQueriesData<Item[]>({ queryKey: itemKeys.lists })
    for (const [key, list] of snapshot) {
      const area = (key[2] as ItemsFilter | undefined)?.area
      if (list && (!area || area === created.area)) qc.setQueryData<Item[]>(key, [...list, created])
    }
    return snapshot
  },
  onError: (_err, _vars, snapshot, { client }) => restore(client, snapshot),
  onSettled: (_data, _err, _vars, _ctx, { client }) =>
    client.invalidateQueries({ queryKey: itemKeys.all }),
})

export function useCreateItem() {
  const action = useOfflineAction(createItem)
  return {
    ...action,
    mutateAsync: (item: NewItem) => action.mutateAsync({ id: newId(), ...item }),
  }
}

const updateItem = offlineAction('items.update', {
  run: ({ id, changes }: { id: string; changes: ItemChanges }) => api.updateItem(id, changes),
  label: ({ changes }) => changes.title ?? 'a mudança em um item',
  onMutate: ({ id, changes }, { client }) =>
    patchItemLists(client, (items) =>
      items.map((it) => (it.id === id ? { ...it, ...changes } : it)),
    ),
  onError: (_err, _vars, snapshot, { client }) => restore(client, snapshot),
  onSettled: (_data, _err, _vars, _ctx, { client }) => {
    void client.invalidateQueries({ queryKey: itemKeys.all })
    void client.invalidateQueries({ queryKey: financeKey })
  },
})

export function useUpdateItem() {
  return useOfflineAction(updateItem)
}

const deleteItem = offlineAction('items.delete', {
  run: (id: string) => api.deleteItem(id),
  label: () => 'a exclusão de um item',
  onMutate: (id, { client }) =>
    patchItemLists(client, (items) => items.filter((it) => it.id !== id)),
  onError: (_err, _id, snapshot, { client }) => restore(client, snapshot),
  onSettled: (_data, _err, _id, _ctx, { client }) => {
    void client.invalidateQueries({ queryKey: itemKeys.all })
    void client.invalidateQueries({ queryKey: itemKeys.completionsAll })
    void client.invalidateQueries({ queryKey: financeKey })
  },
})

export function useDeleteItem() {
  return useOfflineAction(deleteItem)
}

// ------------------------------------------------------------------- marcar como feito

export type ToggleCompletionVars = {
  itemId: string
  occurrenceDate: string
  /** true = marcar como feito; false = desmarcar. */
  done: boolean
}

const toggleCompletion = offlineAction('items.toggle', {
  run: ({ itemId, occurrenceDate, done }: ToggleCompletionVars) =>
    done
      ? api.completeOccurrence(itemId, occurrenceDate)
      : api.uncompleteOccurrence(itemId, occurrenceDate),
  label: () => 'marcar um item como feito',
  onMutate: async ({ itemId, occurrenceDate, done }, { client: qc }) => {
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
  onError: (_err, _vars, snapshot, { client }) => restore(client, snapshot),
  onSettled: (_data, _err, _vars, _ctx, { client }) => {
    void client.invalidateQueries({ queryKey: itemKeys.completionsAll })
    void client.invalidateQueries({ queryKey: itemKeys.projects })
    void client.invalidateQueries({ queryKey: financeKey })
  },
})

/** Marca ou desmarca uma ocorrência, com atualização otimista. */
export function useToggleCompletion() {
  return useOfflineAction(toggleCompletion)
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
