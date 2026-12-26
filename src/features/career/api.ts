import type { ISODate } from '../../lib/dates'
import type {
  CareerCourse,
  CareerFeedback,
  CareerFeedbackChanges,
  NewCareerFeedback,
  NewSelfReview,
  SelfReview,
  SelfReviewChanges,
} from '../../lib/db'
import { MATERIALS_BUCKET } from '../../lib/db'
import { supabase } from '../../lib/supabase'
import { materialFileUrl, removeFiles } from '../studies/api'
import { certificatePath, type CourseValues } from './courses'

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

// ------------------------------------------------------------------- cursos e certificados

export async function fetchCareerCourses(): Promise<CareerCourse[]> {
  const { data, error } = await supabase
    .from('career_courses')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export type SaveCourseInput = {
  userId: string
  /** O curso que está sendo editado; sem ele, cria. */
  course?: CareerCourse
  values: CourseValues
  /** Arquivo novo, null para tirar o atual, ou undefined para não mexer. */
  certificate?: File | null
}

/** Salva o curso; o certificado antigo só é apagado depois que o novo está guardado. */
export async function saveCareerCourse(input: SaveCourseInput): Promise<void> {
  const { userId, course, values, certificate } = input
  let path: string | null = null
  if (certificate) {
    path = certificatePath(userId, certificate.name, crypto.randomUUID())
    const { error } = await supabase.storage
      .from(MATERIALS_BUCKET)
      .upload(path, certificate, { contentType: certificate.type || undefined, upsert: false })
    if (error) throw error
  }
  const row = {
    ...values,
    ...(certificate !== undefined && {
      certificate_path: path,
      certificate_name: certificate ? certificate.name.slice(-300) : null,
    }),
  }
  const { error } = course
    ? await supabase.from('career_courses').update(row).eq('id', course.id)
    : await supabase.from('career_courses').insert(row)
  if (error) {
    if (path) await removeFiles([path])
    throw error
  }
  if (certificate !== undefined && course?.certificate_path) {
    await removeFiles([course.certificate_path])
  }
}

export async function deleteCareerCourse(course: CareerCourse): Promise<void> {
  const { error } = await supabase.from('career_courses').delete().eq('id', course.id)
  if (error) throw error
  if (course.certificate_path) await removeFiles([course.certificate_path])
}

/** Link temporário para abrir o certificado. */
export function certificateUrl(path: string): Promise<string> {
  return materialFileUrl(path)
}
