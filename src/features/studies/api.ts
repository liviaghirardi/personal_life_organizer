import type {
  Contest,
  ContestChanges,
  ContestSubject,
  ContestTopic,
  NewContest,
} from '../../lib/db'
import { supabase } from '../../lib/supabase'

export type SubjectWithTopics = ContestSubject & { contest_topics: ContestTopic[] }
export type ContestDetail = Contest & { contest_subjects: SubjectWithTopics[] }
/** Para a lista: só o necessário para o progresso. */
export type ContestSummary = Contest & {
  contest_subjects: { id: string; contest_topics: { id: string; studied_on: string | null }[] }[]
}

export async function fetchContests(): Promise<ContestSummary[]> {
  const { data, error } = await supabase
    .from('contests')
    .select('*, contest_subjects(id, contest_topics(id, studied_on))')
    .is('archived_at', null)
    .order('exam_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true })
  if (error) throw error
  return data
}

export async function fetchContest(id: string): Promise<ContestDetail | null> {
  const { data, error } = await supabase
    .from('contests')
    .select('*, contest_subjects(*, contest_topics(*))')
    .eq('id', id)
    .order('position', { referencedTable: 'contest_subjects' })
    .order('created_at', { referencedTable: 'contest_subjects' })
    .order('position', { referencedTable: 'contest_subjects.contest_topics' })
    .order('created_at', { referencedTable: 'contest_subjects.contest_topics' })
    .maybeSingle()
  if (error) throw error
  return data
}

export async function createContest(values: NewContest): Promise<Contest> {
  const { data, error } = await supabase.from('contests').insert(values).select().single()
  if (error) throw error
  return data
}

export async function updateContest(id: string, changes: ContestChanges): Promise<void> {
  const { error } = await supabase.from('contests').update(changes).eq('id', id)
  if (error) throw error
}

export async function deleteContest(id: string): Promise<void> {
  const { error } = await supabase.from('contests').delete().eq('id', id)
  if (error) throw error
}

export async function createSubject(
  contestId: string,
  name: string,
  position: number,
): Promise<ContestSubject> {
  const { data, error } = await supabase
    .from('contest_subjects')
    .insert({ contest_id: contestId, name, position })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function renameSubject(id: string, name: string): Promise<void> {
  const { error } = await supabase.from('contest_subjects').update({ name }).eq('id', id)
  if (error) throw error
}

export async function deleteSubject(id: string): Promise<void> {
  const { error } = await supabase.from('contest_subjects').delete().eq('id', id)
  if (error) throw error
}

/** Cria vários tópicos de uma vez (ex.: a lista colada do edital). */
export async function createTopics(
  subjectId: string,
  titles: string[],
  firstPosition: number,
): Promise<void> {
  const rows = titles.map((title, i) => ({
    subject_id: subjectId,
    title,
    position: firstPosition + i,
  }))
  const { error } = await supabase.from('contest_topics').insert(rows)
  if (error) throw error
}

export async function updateTopic(
  id: string,
  changes: { title?: string; studied_on?: string | null },
): Promise<void> {
  const { error } = await supabase.from('contest_topics').update(changes).eq('id', id)
  if (error) throw error
}

export async function deleteTopic(id: string): Promise<void> {
  const { error } = await supabase.from('contest_topics').delete().eq('id', id)
  if (error) throw error
}
