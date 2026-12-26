import type { NewShoppingItem, ShoppingItem } from '../../lib/db'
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
  const { data, error } = await supabase.from('shopping_items').insert(values).select().single()
  if (error) throw error
  return data
}

export async function deleteShoppingItem(id: string): Promise<void> {
  const { error } = await supabase.from('shopping_items').delete().eq('id', id)
  if (error) throw error
}
