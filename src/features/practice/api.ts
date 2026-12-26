import type {
  NewPracticeCourse,
  NewPracticeLog,
  PracticeCourse,
  PracticeCourseChanges,
  PracticeLog,
} from '../../lib/db'
import type { ISODate } from '../../lib/dates'
import { insertOnce } from '../../lib/offline/actions'
import { supabase } from '../../lib/supabase'

export async function fetchPracticeCourses(): Promise<PracticeCourse[]> {
  const { data, error } = await supabase
    .from('practice_courses')
    .select('*')
    .is('archived_at', null)
    .order('position')
    .order('created_at')
  if (error) throw error
  return data
}

export async function createPracticeCourse(values: NewPracticeCourse): Promise<PracticeCourse> {
  const { data, error } = await supabase.from('practice_courses').insert(values).select().single()
  if (error) throw error
  return data
}

export async function updatePracticeCourse(
  id: string,
  changes: PracticeCourseChanges,
): Promise<void> {
  const { error } = await supabase.from('practice_courses').update(changes).eq('id', id)
  if (error) throw error
}

export async function deletePracticeCourse(id: string): Promise<void> {
  const { error } = await supabase.from('practice_courses').delete().eq('id', id)
  if (error) throw error
}

/** Registros a partir de um dia (inclusive), do mais recente para o mais antigo. */
export async function fetchPracticeLogs(from: ISODate): Promise<PracticeLog[]> {
  const { data, error } = await supabase
    .from('practice_logs')
    .select('*')
    .gte('practiced_on', from)
    .order('practiced_on', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function createPracticeLog(values: NewPracticeLog): Promise<PracticeLog> {
  const { id } = values
  return insertOnce(
    supabase.from('practice_logs').insert(values).select().single(),
    id ? () => supabase.from('practice_logs').select('*').eq('id', id).single() : null,
  )
}

export async function deletePracticeLog(id: string): Promise<void> {
  const { error } = await supabase.from('practice_logs').delete().eq('id', id)
  if (error) throw error
}
