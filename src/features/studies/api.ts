import type {
  Contest,
  ContestChanges,
  ContestSubject,
  ContestTopic,
  NewContest,
  NewQuestionLog,
  QuestionLog,
} from '../../lib/db'
import { supabase } from '../../lib/supabase'

/** Revisão de um tópico: o intervalo e o item da agenda (com a data e se já foi feito). */
export type TopicReviewInfo = {
  interval_days: number
  item_id: string
  items: { date: string | null; item_completions: { occurrence_date: string }[] } | null
}
export type TopicWithReviews = ContestTopic & { topic_reviews: TopicReviewInfo[] }
export type SubjectWithTopics = ContestSubject & { contest_topics: TopicWithReviews[] }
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
    .select(
      '*, contest_subjects(*, contest_topics(*, topic_reviews(interval_days, item_id, items(date, item_completions(occurrence_date)))))',
    )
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

export async function renameTopic(id: string, title: string): Promise<void> {
  const { error } = await supabase.from('contest_topics').update({ title }).eq('id', id)
  if (error) throw error
}

/**
 * Marca o tópico como estudado no dia (ou desmarca com null). O banco cria,
 * remarca ou apaga as revisões de 1, 7 e 30 dias na agenda, tudo de uma vez.
 */
export async function setTopicStudied(id: string, studiedOn: string | null): Promise<void> {
  const { error } = await supabase.rpc('set_topic_studied', {
    p_topic_id: id,
    // A função aceita null (desmarcar), mas o tipo gerado não sabe disso.
    p_studied_on: studiedOn as string,
  })
  if (error) throw error
}

export async function deleteTopic(id: string): Promise<void> {
  const { error } = await supabase.from('contest_topics').delete().eq('id', id)
  if (error) throw error
}

// ------------------------------------------------------------------- questões

export async function fetchQuestionLogs(subjectIds: string[]): Promise<QuestionLog[]> {
  if (subjectIds.length === 0) return []
  const { data, error } = await supabase
    .from('question_logs')
    .select('*')
    .in('subject_id', subjectIds)
    .order('logged_on', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function createQuestionLog(values: NewQuestionLog): Promise<QuestionLog> {
  const { data, error } = await supabase.from('question_logs').insert(values).select().single()
  if (error) throw error
  return data
}

export async function deleteQuestionLog(id: string): Promise<void> {
  const { error } = await supabase.from('question_logs').delete().eq('id', id)
  if (error) throw error
}
