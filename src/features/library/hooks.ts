import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { BookChanges } from '../../lib/db'
import * as api from './api'

const booksKey = ['books'] as const
/** Sob "goals": é uma meta como as outras. */
const goalsKey = ['goals'] as const

export function useBooks() {
  return useQuery({ queryKey: booksKey, queryFn: api.fetchBooks })
}

export function useBookGoal(year: number) {
  return useQuery({
    queryKey: [...goalsKey, 'leitura', year],
    queryFn: () => api.fetchBookGoal(year),
  })
}

function useLibraryMutation<V>(fn: (vars: V) => Promise<void>, key: readonly string[] = booksKey) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  })
}

export const useCreateBook = () => useLibraryMutation(api.createBook)
export const useUpdateBook = () =>
  useLibraryMutation(({ id, changes }: { id: string; changes: BookChanges }) =>
    api.updateBook(id, changes),
  )
export const useDeleteBook = () => useLibraryMutation(api.deleteBook)
export const useCreateLog = () => useLibraryMutation(api.createLog)
export const useDeleteLog = () => useLibraryMutation(api.deleteLog)
export const useSaveBookGoal = () => useLibraryMutation(api.saveBookGoal, goalsKey)
