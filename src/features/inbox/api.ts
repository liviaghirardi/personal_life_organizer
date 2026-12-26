import type { InboxEntry, Item, ItemArea, ItemKind, NewInboxEntry } from '../../lib/db'
import { insertOnce } from '../../lib/offline/actions'
import { supabase } from '../../lib/supabase'

export async function fetchInbox(): Promise<InboxEntry[]> {
  const { data, error } = await supabase
    .from('inbox')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function createInboxEntry(entry: NewInboxEntry): Promise<InboxEntry> {
  const { id } = entry
  return insertOnce(
    supabase.from('inbox').insert(entry).select().single(),
    id ? () => supabase.from('inbox').select('*').eq('id', id).single() : null,
  )
}

export async function deleteInboxEntry(id: string): Promise<void> {
  const { error } = await supabase.from('inbox').delete().eq('id', id)
  if (error) throw error
}

export type OrganizeValues = {
  kind: ItemKind
  title: string
  area: ItemArea
  notes: string | null
  date: string | null
  startTime: string | null
  endTime: string | null
  rrule: string | null
  reminderMinutes: number | null
}

/** Transforma a captura em item numa transação só (função organize_inbox_entry no banco). */
export async function organizeInboxEntry(entryId: string, v: OrganizeValues): Promise<Item> {
  const { data, error } = await supabase.rpc('organize_inbox_entry', {
    p_entry_id: entryId,
    p_kind: v.kind,
    p_title: v.title,
    p_area: v.area,
    p_notes: v.notes ?? undefined,
    p_date: v.date ?? undefined,
    p_start_time: v.startTime ?? undefined,
    p_end_time: v.endTime ?? undefined,
    p_rrule: v.rrule ?? undefined,
    p_reminder_minutes: v.reminderMinutes ?? undefined,
  })
  if (error) throw error
  return data
}
