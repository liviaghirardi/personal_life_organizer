import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { InboxEntry, NewInboxEntry } from '../../lib/db'
import { itemKeys } from '../items/hooks'
import { newId, offlineAction, useOfflineAction } from '../../lib/offline/actions'
import * as api from './api'
import type { OrganizeValues } from './api'

export const inboxKey = ['inbox'] as const

export function useInbox() {
  return useQuery({ queryKey: inboxKey, queryFn: api.fetchInbox })
}

const createEntry = offlineAction('inbox.create', {
  run: (entry: NewInboxEntry) => api.createInboxEntry(entry),
  label: (entry) => entry.content,
  onMutate: async (entry, { client: qc }) => {
    await qc.cancelQueries({ queryKey: inboxKey })
    const previous = qc.getQueryData<InboxEntry[]>(inboxKey)
    const optimistic: InboxEntry = {
      id: entry.id ?? newId(),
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
  onError: (_err, _entry, ctx, { client }) => {
    if (ctx?.previous) client.setQueryData(inboxKey, ctx.previous)
  },
  onSettled: (_data, _err, _entry, _ctx, { client }) =>
    client.invalidateQueries({ queryKey: inboxKey }),
})

/** Anota na caixa de entrada; a captura aparece na lista na hora. */
export function useCreateInboxEntry() {
  const action = useOfflineAction(createEntry)
  return {
    ...action,
    mutate: (entry: NewInboxEntry, callbacks?: Parameters<typeof action.mutate>[1]) =>
      action.mutate({ id: newId(), ...entry }, callbacks),
  }
}

const deleteEntry = offlineAction('inbox.delete', {
  run: (id: string) => api.deleteInboxEntry(id),
  label: () => 'a exclusão de uma captura',
  onMutate: async (id, { client: qc }) => {
    await qc.cancelQueries({ queryKey: inboxKey })
    const previous = qc.getQueryData<InboxEntry[]>(inboxKey)
    if (previous)
      qc.setQueryData<InboxEntry[]>(
        inboxKey,
        previous.filter((e) => e.id !== id),
      )
    return { previous }
  },
  onError: (_err, _id, ctx, { client }) => {
    if (ctx?.previous) client.setQueryData(inboxKey, ctx.previous)
  },
  onSettled: (_data, _err, _id, _ctx, { client }) =>
    client.invalidateQueries({ queryKey: inboxKey }),
})

export function useDeleteInboxEntry() {
  return useOfflineAction(deleteEntry)
}

/**
 * Transforma a captura em item. Espera a confirmação do banco (é rápido) para,
 * se der erro, o formulário continuar aberto com o que foi preenchido.
 */
export function useOrganizeInboxEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ entryId, values }: { entryId: string; values: OrganizeValues }) =>
      api.organizeInboxEntry(entryId, values),
    onSuccess: (_item, { entryId }) => {
      qc.setQueryData<InboxEntry[]>(inboxKey, (old) => old?.filter((e) => e.id !== entryId))
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: inboxKey })
      qc.invalidateQueries({ queryKey: itemKeys.all })
    },
  })
}
