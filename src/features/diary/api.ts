import type { ISODate } from '../../lib/dates'
import type { JournalEntryChanges } from '../../lib/db'
import { supabase } from '../../lib/supabase'
import { monthBounds, type MonthKey } from '../finance/finance'
import { type Entry, type EntrySummary, parseSearch } from './diary'

const SUMMARY = 'id, entry_date, title, content_text, is_important, tags, created_at'
const FULL = `${SUMMARY}, content` as const

export const PAGE_SIZE = 30

export type EntryFilter = { query: string; important: boolean }

/** Registros do mais novo para o mais antigo, em partes de PAGE_SIZE. */
export async function fetchEntries(filter: EntryFilter, offset: number): Promise<EntrySummary[]> {
  let request = supabase.from('journal_entries').select(SUMMARY)
  if (filter.important) request = request.eq('is_important', true)
  const search = parseSearch(filter.query)
  if (search.kind === 'tag') request = request.contains('tags', [search.tag])
  if (search.kind === 'text')
    request = request.textSearch('search', search.terms, { config: 'pt_sem_acento' })
  const { data, error } = await request
    .order('entry_date', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id')
    .range(offset, offset + PAGE_SIZE - 1)
  if (error) throw error
  return data
}

export async function fetchMonth(month: MonthKey): Promise<EntrySummary[]> {
  const { from, to } = monthBounds(month)
  const { data, error } = await supabase
    .from('journal_entries')
    .select(SUMMARY)
    .gte('entry_date', from)
    .lte('entry_date', to)
    .order('entry_date', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function fetchEntry(id: string): Promise<Entry | null> {
  const { data, error } = await supabase
    .from('journal_entries')
    .select(FULL)
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function createEntry(date: ISODate): Promise<Entry> {
  const { data, error } = await supabase
    .from('journal_entries')
    .insert({ entry_date: date })
    .select(FULL)
    .single()
  if (error) throw error
  return data
}

export async function updateEntry(id: string, changes: JournalEntryChanges): Promise<void> {
  // Pede a linha de volta: se ela não existe mais, é erro, e não "Salvo".
  const { error } = await supabase
    .from('journal_entries')
    .update(changes)
    .eq('id', id)
    .select('id')
    .single()
  if (error) throw error
}

export async function deleteEntry(id: string): Promise<void> {
  const { error } = await supabase.from('journal_entries').delete().eq('id', id)
  if (error) throw error
}
