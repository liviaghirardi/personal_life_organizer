import type { NewShoppingItem, ShoppingItem } from '../../lib/db'
import { insertOnce } from '../../lib/offline/actions'
import { supabase } from '../../lib/supabase'

/** Itens ainda não comprados. */
export async function fetchPendingShopping(): Promise<ShoppingItem[]> {
  const { data, error } = await supabase
    .from('shopping_items')
    .select('*')
    .is('checked_at', null)
    .order('position')
    .order('created_at')
  if (error) throw error
  return data
}

export async function createShoppingItem(values: NewShoppingItem): Promise<ShoppingItem> {
  const { id } = values
  return insertOnce(
    supabase.from('shopping_items').insert(values).select().single(),
    id ? () => supabase.from('shopping_items').select('*').eq('id', id).single() : null,
  )
}

export async function deleteShoppingItem(id: string): Promise<void> {
  const { error } = await supabase.from('shopping_items').delete().eq('id', id)
  if (error) throw error
}

/** Últimos itens comprados, do mais recente para o mais antigo. */
export async function fetchRecentlyChecked(limit = 30): Promise<ShoppingItem[]> {
  const { data, error } = await supabase
    .from('shopping_items')
    .select('*')
    .not('checked_at', 'is', null)
    .order('checked_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data
}

/** Marca como comprado (agora) ou volta para a lista. */
export async function setShoppingChecked(id: string, checked: boolean): Promise<void> {
  const { error } = await supabase
    .from('shopping_items')
    .update({ checked_at: checked ? new Date().toISOString() : null })
    .eq('id', id)
  if (error) throw error
}

/** Vários itens de uma vez (ingredientes de uma refeição). */
export async function createShoppingItems(values: NewShoppingItem[]): Promise<number> {
  const { error, count } = await supabase.from('shopping_items').insert(values, { count: 'exact' })
  if (error) throw error
  return count ?? values.length
}

/** Apaga todos os itens já comprados. */
export async function clearCheckedShopping(): Promise<void> {
  const { error } = await supabase.from('shopping_items').delete().not('checked_at', 'is', null)
  if (error) throw error
}
