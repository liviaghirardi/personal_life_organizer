import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { NewShoppingItem, ShoppingItem } from '../../lib/db'
import { newId, offlineAction, useOfflineAction } from '../../lib/offline/actions'
import * as api from './api'

export const shoppingKeys = {
  all: ['shopping'] as const,
  pending: ['shopping', 'pending'] as const,
  checked: ['shopping', 'checked'] as const,
}

export function usePendingShopping() {
  return useQuery({ queryKey: shoppingKeys.pending, queryFn: api.fetchPendingShopping })
}

export function useRecentlyChecked() {
  return useQuery({ queryKey: shoppingKeys.checked, queryFn: () => api.fetchRecentlyChecked() })
}

function useShoppingMutation<T, R>(fn: (vars: T) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: shoppingKeys.all }),
  })
}

type Lists = { pending?: ShoppingItem[]; done?: ShoppingItem[] }

/** Muda as duas listas na hora e devolve como estavam. */
async function patchLists(
  qc: QueryClient,
  patch: (lists: { pending: ShoppingItem[]; done: ShoppingItem[] }) => Lists,
): Promise<Lists> {
  await qc.cancelQueries({ queryKey: shoppingKeys.all })
  const before: Lists = {
    pending: qc.getQueryData<ShoppingItem[]>(shoppingKeys.pending),
    done: qc.getQueryData<ShoppingItem[]>(shoppingKeys.checked),
  }
  const after = patch({ pending: before.pending ?? [], done: before.done ?? [] })
  // Uma lista que ainda não carregou continua por carregar.
  if (before.pending) qc.setQueryData(shoppingKeys.pending, after.pending)
  if (before.done) qc.setQueryData(shoppingKeys.checked, after.done)
  return before
}

function restoreLists(qc: QueryClient, before: Lists | undefined) {
  qc.setQueryData(shoppingKeys.pending, before?.pending)
  qc.setQueryData(shoppingKeys.checked, before?.done)
}

const reloadShopping = (qc: QueryClient) => qc.invalidateQueries({ queryKey: shoppingKeys.all })

const addToShopping = offlineAction('shopping.add', {
  run: (values: NewShoppingItem) => api.createShoppingItem(values),
  label: (values) => values.name,
  onMutate: (values, { client }) =>
    patchLists(client, ({ pending, done }) => {
      const now = new Date().toISOString()
      const added: ShoppingItem = {
        id: values.id ?? newId(),
        user_id: '',
        name: values.name,
        quantity: values.quantity ?? null,
        category: values.category ?? null,
        source: values.source ?? 'avulso',
        meal_id: values.meal_id ?? null,
        skincare_product_id: values.skincare_product_id ?? null,
        position: values.position ?? 0,
        checked_at: null,
        created_at: now,
        updated_at: now,
      }
      return { pending: [...pending, added], done }
    }),
  onError: (_err, _vars, before, { client }) => restoreLists(client, before),
  onSettled: (_data, _err, _vars, _ctx, { client }) => reloadShopping(client),
})

export function useAddToShopping() {
  const action = useOfflineAction(addToShopping)
  return {
    ...action,
    mutateAsync: (values: NewShoppingItem) => action.mutateAsync({ id: newId(), ...values }),
  }
}

const removeFromShopping = offlineAction('shopping.remove', {
  run: (id: string) => api.deleteShoppingItem(id),
  label: () => 'tirar um item da lista de compras',
  onMutate: (id, { client }) =>
    patchLists(client, ({ pending, done }) => ({
      pending: pending.filter((i) => i.id !== id),
      done: done.filter((i) => i.id !== id),
    })),
  onError: (_err, _vars, before, { client }) => restoreLists(client, before),
  onSettled: (_data, _err, _vars, _ctx, { client }) => reloadShopping(client),
})

export function useRemoveFromShopping() {
  return useOfflineAction(removeFromShopping)
}

export function useAddManyToShopping() {
  return useShoppingMutation((values: NewShoppingItem[]) => api.createShoppingItems(values))
}

export function useClearChecked() {
  return useShoppingMutation(() => api.clearCheckedShopping())
}

type CheckVars = { item: ShoppingItem; checked: boolean }

const toggleShopping = offlineAction('shopping.toggle', {
  run: ({ item, checked }: CheckVars) => api.setShoppingChecked(item.id, checked),
  label: ({ item }) => item.name,
  onMutate: ({ item, checked }, { client }) => {
    const moved = { ...item, checked_at: checked ? new Date().toISOString() : null }
    return patchLists(client, ({ pending, done }) => {
      const others = {
        pending: pending.filter((i) => i.id !== item.id),
        done: done.filter((i) => i.id !== item.id),
      }
      return checked
        ? { ...others, done: [moved, ...others.done] }
        : { ...others, pending: [...others.pending, moved] }
    })
  },
  onError: (_err, _vars, before, { client }) => restoreLists(client, before),
  onSettled: (_data, _err, _vars, _ctx, { client }) => reloadShopping(client),
})

/** Marca na hora (o item muda de lista); se o banco recusar, volta como estava. */
export function useToggleShopping() {
  return useOfflineAction(toggleShopping)
}
