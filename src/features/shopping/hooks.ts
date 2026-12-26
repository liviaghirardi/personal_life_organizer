import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { NewShoppingItem } from '../../lib/db'
import * as api from './api'

export const shoppingKeys = {
  all: ['shopping'] as const,
  pending: ['shopping', 'pending'] as const,
}

export function usePendingShopping() {
  return useQuery({ queryKey: shoppingKeys.pending, queryFn: api.fetchPendingShopping })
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
