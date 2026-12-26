import type { ISODate } from '../../lib/dates'
import type { NewWeeklyReview, WeeklyReview } from '../../lib/db'
import { supabase } from '../../lib/supabase'

/** Revisões das semanas pedidas (pela segunda-feira). */
export async function fetchWeeklyReviews(weeks: ISODate[]): Promise<WeeklyReview[]> {
  const { data, error } = await supabase.from('weekly_reviews').select('*').in('week_start', weeks)
  if (error) throw error
  return data
}

/** Cria a revisão da semana ou atualiza a que já existe. */
export async function saveWeeklyReview(values: NewWeeklyReview): Promise<void> {
  const { error } = await supabase
    .from('weekly_reviews')
    .upsert(values, { onConflict: 'user_id,week_start' })
  if (error) throw error
}

/** O item da agenda que lembra da revisão; null = lembrete desligado. */
export async function fetchWeeklyReminder(): Promise<{ item_id: string } | null> {
  const { data, error } = await supabase
    .from('weekly_review_reminders')
    .select('item_id, item:items(archived_at)')
    .maybeSingle()
  if (error) throw error
  // Arquivado na agenda também conta como desligado.
  if (!data?.item || data.item.archived_at) return null
  return { item_id: data.item_id }
}

/** Liga o lembrete a partir de `first`, o domingo desta semana. */
export async function enableWeeklyReminder(first: ISODate): Promise<void> {
  const { error } = await supabase.rpc('enable_weekly_review_reminder', { p_first: first })
  if (error) throw error
}

/** Desliga o lembrete; o item sai da agenda junto. */
export async function disableWeeklyReminder(itemId: string): Promise<void> {
  const { error } = await supabase.from('weekly_review_reminders').delete().eq('item_id', itemId)
  if (error) throw error
}
