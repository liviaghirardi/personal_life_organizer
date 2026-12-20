import type { InboxEntry, NewInboxEntry } from '../../lib/db'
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
  const { data, error } = await supabase.from('inbox').insert(entry).select().single()
  if (error) throw error
  return data
}

export async function deleteInboxEntry(id: string): Promise<void> {
  const { error } = await supabase.from('inbox').delete().eq('id', id)
  if (error) throw error
}
