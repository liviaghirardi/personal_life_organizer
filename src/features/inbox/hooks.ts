import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { InboxEntry, NewInboxEntry } from '../../lib/db'
import * as api from './api'

export const inboxKey = ['inbox'] as const

export function useInbox() {
  return useQuery({ queryKey: inboxKey, queryFn: api.fetchInbox })
}

/** Anota na caixa de entrada; a captura aparece na lista na hora. */
export function useCreateInboxEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (entry: NewInboxEntry) => api.createInboxEntry(entry),
    onMutate: async (entry) => {
      await qc.cancelQueries({ queryKey: inboxKey })
      const previous = qc.getQueryData<InboxEntry[]>(inboxKey)
      const optimistic: InboxEntry = {
        id: `otimista-${Date.now()}`,
        user_id: '',
        content: entry.content,
        area: entry.area ?? null,
        rrule: entry.rrule ?? null,
        remind_at: entry.remind_at ?? null,
        created_at: new Date().toISOString(),
      }
      if (previous) qc.setQueryData<InboxEntry[]>(inboxKey, [optimistic, ...previous])
      return { previous }
    },
    onError: (_err, _entry, ctx) => {
      if (ctx?.previous) qc.setQueryData(inboxKey, ctx.previous)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: inboxKey }),
  })
}

export function useDeleteInboxEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteInboxEntry(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: inboxKey })
      const previous = qc.getQueryData<InboxEntry[]>(inboxKey)
      if (previous)
        qc.setQueryData<InboxEntry[]>(
          inboxKey,
          previous.filter((e) => e.id !== id),
        )
      return { previous }
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.previous) qc.setQueryData(inboxKey, ctx.previous)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: inboxKey }),
  })
}
