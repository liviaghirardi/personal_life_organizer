import type { Item, ItemArea, ItemChanges, ItemCompletion, NewItem } from '../../lib/db'
import { insertOnce } from '../../lib/offline/actions'
import { supabase } from '../../lib/supabase'

export type ItemsFilter = {
  area?: ItemArea
  /** Inclui itens arquivados (padrão: não). */
  includeArchived?: boolean
}

/** Período fechado de datas no formato AAAA-MM-DD. */
export type DateRange = { from: string; to: string }

export async function fetchItems(filter: ItemsFilter = {}): Promise<Item[]> {
  let query = supabase
    .from('items')
    .select('*')
    .order('date', { ascending: true, nullsFirst: false })
    .order('start_time', { ascending: true, nullsFirst: true })
    .order('created_at', { ascending: true })
  if (filter.area) query = query.eq('area', filter.area)
  if (!filter.includeArchived) query = query.is('archived_at', null)
  const { data, error } = await query
  if (error) throw error
  return data
}

export async function createItem(item: NewItem): Promise<Item> {
  const { id } = item
  return insertOnce(
    supabase.from('items').insert(item).select().single(),
    id ? () => supabase.from('items').select('*').eq('id', id).single() : null,
  )
}

export async function updateItem(id: string, changes: ItemChanges): Promise<Item> {
  const { data, error } = await supabase
    .from('items')
    .update(changes)
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function deleteItem(id: string): Promise<void> {
  const { error } = await supabase.from('items').delete().eq('id', id)
  if (error) throw error
}

export async function fetchCompletions(range: DateRange): Promise<ItemCompletion[]> {
  const { data, error } = await supabase
    .from('item_completions')
    .select('*')
    .gte('occurrence_date', range.from)
    .lte('occurrence_date', range.to)
  if (error) throw error
  return data
}

/** Marca a ocorrência como feita. Se já estiver feita, não faz nada. */
export async function completeOccurrence(itemId: string, occurrenceDate: string): Promise<void> {
  const { error } = await supabase
    .from('item_completions')
    .upsert(
      { item_id: itemId, occurrence_date: occurrenceDate },
      { onConflict: 'item_id,occurrence_date', ignoreDuplicates: true },
    )
  if (error) throw error
}

export async function uncompleteOccurrence(itemId: string, occurrenceDate: string): Promise<void> {
  const { error } = await supabase
    .from('item_completions')
    .delete()
    .eq('item_id', itemId)
    .eq('occurrence_date', occurrenceDate)
  if (error) throw error
}
