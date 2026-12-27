import {
  type InfiniteData,
  keepPreviousData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import type { JournalEntryChanges } from '../../lib/db'
import type { MonthKey } from '../finance/finance'
import * as api from './api'
import type { Entry, EntrySummary } from './diary'
import { forgetUnsaved, keepUnsaved } from './unsaved'

/**
 * Tudo começa com 'diary': é o que mantém o diário fora da cópia guardada no
 * aparelho. Pelo mesmo motivo, nada aqui usa as ações offline, que guardam a
 * fila no aparelho.
 */
export const diaryKeys = {
  lists: ['diary', 'list'] as const,
  list: (filter: api.EntryFilter) => ['diary', 'list', filter] as const,
  months: ['diary', 'month'] as const,
  month: (month: MonthKey) => ['diary', 'month', month] as const,
  entry: (id: string) => ['diary', 'entry', id] as const,
}

export function useEntries(filter: api.EntryFilter) {
  return useInfiniteQuery({
    queryKey: diaryKeys.list(filter),
    queryFn: ({ pageParam }) => api.fetchEntries(filter, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, offset) =>
      last.length === api.PAGE_SIZE ? offset + api.PAGE_SIZE : undefined,
    placeholderData: keepPreviousData,
  })
}

export function useMonthEntries(month: MonthKey) {
  return useQuery({ queryKey: diaryKeys.month(month), queryFn: () => api.fetchMonth(month) })
}

/** Não recarrega sozinho: com o registro aberto, o editor é a fonte de verdade. */
export function useEntry(id: string) {
  return useQuery({
    queryKey: diaryKeys.entry(id),
    queryFn: () => api.fetchEntry(id),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}

const refreshLists = (qc: QueryClient, refetchType: 'active' | 'none' = 'active') =>
  Promise.all([
    qc.invalidateQueries({ queryKey: diaryKeys.lists, refetchType }),
    qc.invalidateQueries({ queryKey: diaryKeys.months, refetchType }),
  ])

export function useCreateEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.createEntry,
    onSuccess: (entry) => qc.setQueryData<Entry>(diaryKeys.entry(entry.id), entry),
    onSettled: () => void refreshLists(qc),
  })
}

type SaveVars = { id: string; changes: JournalEntryChanges }

/** Salva mudanças de um registro; a lista e o calendário mudam na hora. */
export function useSaveEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, changes }: SaveVars) => api.updateEntry(id, changes),
    onMutate: ({ id, changes }) => {
      const { content: _content, ...summary } = changes
      const patch = (e: EntrySummary) => (e.id === id ? ({ ...e, ...summary } as EntrySummary) : e)
      qc.setQueriesData<InfiniteData<EntrySummary[]>>({ queryKey: diaryKeys.lists }, (old) =>
        old ? { ...old, pages: old.pages.map((page) => page.map(patch)) } : old,
      )
      qc.setQueriesData<EntrySummary[]>({ queryKey: diaryKeys.months }, (old) => old?.map(patch))
      qc.setQueryData<Entry | null>(diaryKeys.entry(id), (old) =>
        old ? ({ ...old, ...changes } as Entry) : old,
      )
    },
    onSuccess: (_data, { id, changes }) => {
      forgetUnsaved(id)
      // Data e estrela mudam o lugar do registro; o texto só vale na próxima busca,
      // para a lista não se mexer enquanto a pessoa escreve.
      const moves = changes.entry_date !== undefined || changes.is_important !== undefined
      void refreshLists(qc, moves ? 'active' : 'none')
    },
    onError: (_error, { id, changes }) => keepUnsaved(id, changes),
  })
}

export function useDeleteEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.deleteEntry,
    onSuccess: (_data, id) => {
      forgetUnsaved(id)
      return refreshLists(qc)
    },
  })
}
