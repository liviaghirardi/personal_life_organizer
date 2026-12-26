import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { NewShoppingItem, ShoppingItem } from '../../lib/db'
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

export function useAddToShopping() {
  return useShoppingMutation((values: NewShoppingItem) => api.createShoppingItem(values))
}

export function useRemoveFromShopping() {
  return useShoppingMutation((id: string) => api.deleteShoppingItem(id))
}

export function useAddManyToShopping() {
  return useShoppingMutation((values: NewShoppingItem[]) => api.createShoppingItems(values))
}

export function useClearChecked() {
  return useShoppingMutation(() => api.clearCheckedShopping())
}

type CheckVars = { item: ShoppingItem; checked: boolean }

/** Marca na hora (o item muda de lista); se o banco recusar, volta como estava. */
export function useToggleShopping() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ item, checked }: CheckVars) => api.setShoppingChecked(item.id, checked),
    onMutate: async ({ item, checked }: CheckVars) => {
      await qc.cancelQueries({ queryKey: shoppingKeys.all })
      const pending = qc.getQueryData<ShoppingItem[]>(shoppingKeys.pending)
      const done = qc.getQueryData<ShoppingItem[]>(shoppingKeys.checked)
      const moved = { ...item, checked_at: checked ? new Date().toISOString() : null }
      qc.setQueryData<ShoppingItem[]>(shoppingKeys.pending, (list = []) =>
        checked ? list.filter((i) => i.id !== item.id) : [...list, moved],
      )
      qc.setQueryData<ShoppingItem[]>(shoppingKeys.checked, (list = []) =>
        checked ? [moved, ...list] : list.filter((i) => i.id !== item.id),
      )
      return { pending, done }
    },
    onError: (_err, _vars, ctx) => {
      qc.setQueryData(shoppingKeys.pending, ctx?.pending)
      qc.setQueryData(shoppingKeys.checked, ctx?.done)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: shoppingKeys.all }),
  })
}
