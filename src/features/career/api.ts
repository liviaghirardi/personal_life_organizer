import type { ISODate } from '../../lib/dates'
import type {
  CareerFeedback,
  CareerFeedbackChanges,
  NewCareerFeedback,
  NewSelfReview,
  SelfReview,
  SelfReviewChanges,
} from '../../lib/db'
import { supabase } from '../../lib/supabase'

export async function fetchFeedbacks(): Promise<CareerFeedback[]> {
  const { data, error } = await supabase
    .from('career_feedbacks')
    .select('*')
    .order('received_on', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function createFeedback(values: NewCareerFeedback): Promise<CareerFeedback> {
  const { data, error } = await supabase.from('career_feedbacks').insert(values).select().single()
  if (error) throw error
  return data
}

export async function updateFeedback(id: string, changes: CareerFeedbackChanges): Promise<void> {
  const { error } = await supabase.from('career_feedbacks').update(changes).eq('id', id)
  if (error) throw error
}

export async function deleteFeedback(id: string): Promise<void> {
  const { error } = await supabase.from('career_feedbacks').delete().eq('id', id)
  if (error) throw error
}

// ------------------------------------------------------------------- autoavaliação mensal

export async function fetchSelfReviews(): Promise<SelfReview[]> {
  const { data, error } = await supabase
    .from('career_self_reviews')
    .select('*')
    .order('month', { ascending: false })
  if (error) throw error
  return data
}

export async function createSelfReview(values: NewSelfReview): Promise<SelfReview> {
  const { data, error } = await supabase
    .from('career_self_reviews')
    .insert(values)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateSelfReview(id: string, changes: SelfReviewChanges): Promise<void> {
  const { error } = await supabase.from('career_self_reviews').update(changes).eq('id', id)
  if (error) throw error
}

export async function deleteSelfReview(id: string): Promise<void> {
  const { error } = await supabase.from('career_self_reviews').delete().eq('id', id)
  if (error) throw error
}

/** O item da agenda que lembra da autoavaliação; null = lembrete desligado. */
export async function fetchReviewReminder(): Promise<{ item_id: string } | null> {
  const { data, error } = await supabase
    .from('career_review_reminders')
    .select('item_id, item:items(archived_at)')
    .maybeSingle()
  if (error) throw error
  // Arquivado na agenda também conta como desligado.
  if (!data?.item || data.item.archived_at) return null
  return { item_id: data.item_id }
}

/** Liga o lembrete a partir de `first`, o último dia do mês atual. */
export async function enableReviewReminder(first: ISODate): Promise<void> {
  const { error } = await supabase.rpc('enable_review_reminder', { p_first: first })
  if (error) throw error
}

/** Desliga o lembrete; o item sai da agenda junto. */
export async function disableReviewReminder(itemId: string): Promise<void> {
  const { error } = await supabase.from('career_review_reminders').delete().eq('item_id', itemId)
  if (error) throw error
}
