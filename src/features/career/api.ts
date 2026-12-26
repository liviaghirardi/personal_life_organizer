import type { CareerFeedback, CareerFeedbackChanges, NewCareerFeedback } from '../../lib/db'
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
