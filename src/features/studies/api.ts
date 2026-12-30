import type {
  Contest,
  Course,
  CourseChanges,
  CourseDeadline,
  DeadlineKind,
  Grade,
  GradeChanges,
  NewCourse,
  NewGrade,
  NotebookPage,
  NotebookPageChanges,
  NotebookPageMeta,
  NotebookTag,
  ContestChanges,
  ContestDayOff,
  ContestSubject,
  ContestTopic,
  NewContest,
  NewQuestionLog,
  QuestionLog,
  ScheduleAdjustment,
  Material,
} from '../../lib/db'
import { MATERIALS_BUCKET } from '../../lib/db'
import { insertOnce } from '../../lib/offline/actions'
import { supabase } from '../../lib/supabase'
import { fileTitle, storagePath } from './materials'

/** Revisão de um tópico: o intervalo e o item da agenda (com a data e se já foi feito). */
export type TopicReviewInfo = {
  interval_days: number
  item_id: string
  items: { date: string | null; item_completions: { occurrence_date: string }[] } | null
}
/** Tarefa "Estudar <tópico>" na agenda: o dia planejado e se já foi feita. */
export type StudyItemInfo = {
  date: string | null
  item_completions: { occurrence_date: string }[]
}
export type TopicWithReviews = ContestTopic & {
  topic_reviews: TopicReviewInfo[]
  study_item: StudyItemInfo | null
}
export type SubjectWithTopics = ContestSubject & { contest_topics: TopicWithReviews[] }
export type ContestDetail = Contest & {
  contest_subjects: SubjectWithTopics[]
  contest_days_off: Pick<ContestDayOff, 'id' | 'day'>[]
}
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
      '*, contest_days_off(id, day), contest_subjects(*, contest_topics(*, study_item:items!contest_topics_study_item_fk(date, item_completions(occurrence_date)), topic_reviews(interval_days, item_id, items(date, item_completions(occurrence_date)))))',
    )
    .eq('id', id)
    .order('position', { referencedTable: 'contest_subjects' })
    .order('created_at', { referencedTable: 'contest_subjects' })
    .order('position', { referencedTable: 'contest_subjects.contest_topics' })
    .order('created_at', { referencedTable: 'contest_subjects.contest_topics' })
    .order('day', { referencedTable: 'contest_days_off' })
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

/** Marca ou muda o dia de estudo do tópico na agenda; null tira do cronograma. */
export async function planTopic(id: string, date: string | null): Promise<void> {
  const { error } = await supabase.rpc('plan_topic', {
    p_topic_id: id,
    // A função aceita null, mas o tipo gerado não sabe disso.
    p_date: date as string,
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
  const { id } = values
  return insertOnce(
    supabase.from('question_logs').insert(values).select().single(),
    id ? () => supabase.from('question_logs').select('*').eq('id', id).single() : null,
  )
}

export async function deleteQuestionLog(id: string): Promise<void> {
  const { error } = await supabase.from('question_logs').delete().eq('id', id)
  if (error) throw error
}

// ------------------------------------------------------------------- cronograma

export type AdjustMode = 'empurrar' | 'redistribuir' | 'pular'

export type AdjustOptions = {
  /** A partir de quando (empurrar e redistribuir). */
  from?: string
  /** Quantos dias empurrar. */
  days?: number
  /** Dias para pular. */
  dates?: string[]
}

export type ScheduleChange = {
  item_id: string | null
  topic_id: string
  title: string
  kind: 'estudo' | 'revisao'
  from: string | null
  to: string
}

export type ScheduleResult = {
  applied: boolean
  adjustment_id: string | null
  changes: ScheduleChange[]
  /** Tópicos que não couberam até a prova. */
  unplaced: string[]
}

/**
 * Reajusta o cronograma. Com apply = false só calcula a prévia; com true,
 * aplica e guarda o reajuste para poder desfazer. Toda a regra está no banco.
 */
export async function adjustSchedule(
  contestId: string,
  mode: AdjustMode,
  options: AdjustOptions,
  apply: boolean,
): Promise<ScheduleResult> {
  const { data, error } = await supabase.rpc('adjust_contest_schedule', {
    p_contest_id: contestId,
    p_mode: mode,
    p_apply: apply,
    ...(options.from ? { p_from: options.from } : {}),
    ...(options.days !== undefined ? { p_days: options.days } : {}),
    ...(options.dates ? { p_dates: options.dates } : {}),
  })
  if (error) throw error
  return data as unknown as ScheduleResult
}

/** Último reajuste que ainda dá para desfazer. */
export async function fetchLastAdjustment(contestId: string): Promise<ScheduleAdjustment | null> {
  const { data, error } = await supabase
    .from('schedule_adjustments')
    .select('*')
    .eq('contest_id', contestId)
    .is('undone_at', null)
    .order('seq', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return data
}

/** Desfaz o último reajuste; devolve quantos itens voltaram. */
export async function undoAdjustment(id: string): Promise<number> {
  const { data, error } = await supabase.rpc('undo_schedule_adjustment', {
    p_adjustment_id: id,
  })
  if (error) throw error
  return (data as { restored?: number } | null)?.restored ?? 0
}

export async function deleteDayOff(id: string): Promise<void> {
  const { error } = await supabase.from('contest_days_off').delete().eq('id', id)
  if (error) throw error
}

// ------------------------------------------------------------------- faculdade

export type CourseWithGrades = Course & { grades: Grade[] }

/** Para a aba Faculdade: notas, quantas páginas no caderno e a última edição. */
export type CourseSummary = CourseWithGrades & {
  pages: { count: number }[]
  last_page: { updated_at: string }[]
}

/** Disciplinas ativas com as notas e o resumo do caderno, na ordem da tela. */
export async function fetchCourses(): Promise<CourseSummary[]> {
  const { data, error } = await supabase
    .from('courses')
    .select('*, grades(*), pages:notebook_pages(count), last_page:notebook_pages(updated_at)')
    .is('archived_at', null)
    .order('position')
    .order('created_at')
    .order('position', { referencedTable: 'grades' })
    .order('created_at', { referencedTable: 'grades' })
    .order('updated_at', { referencedTable: 'last_page', ascending: false })
    .limit(1, { referencedTable: 'last_page' })
  if (error) throw error
  return data
}

export async function fetchCourse(id: string): Promise<CourseWithGrades | null> {
  const { data, error } = await supabase
    .from('courses')
    .select('*, grades(*)')
    .eq('id', id)
    .order('position', { referencedTable: 'grades' })
    .order('created_at', { referencedTable: 'grades' })
    .maybeSingle()
  if (error) throw error
  return data
}

export async function createCourse(values: NewCourse): Promise<Course> {
  const { data, error } = await supabase.from('courses').insert(values).select().single()
  if (error) throw error
  return data
}

export async function updateCourse(id: string, changes: CourseChanges): Promise<void> {
  const { error } = await supabase.from('courses').update(changes).eq('id', id)
  if (error) throw error
}

export async function deleteCourse(id: string): Promise<void> {
  // Os registros dos materiais saem em cascata; os arquivos do Storage, não.
  const { data: files, error: listError } = await supabase
    .from('materials')
    .select('storage_path')
    .eq('course_id', id)
    .not('storage_path', 'is', null)
  if (listError) throw listError
  const { error } = await supabase.from('courses').delete().eq('id', id)
  if (error) throw error
  await removeFiles(files.map((f) => f.storage_path).filter((p): p is string => Boolean(p)))
}

// ------------------------------------------------------------------ materiais

/** Apaga arquivos do bucket sem travar a exclusão: um arquivo que sobrar não aparece no app. */
export async function removeFiles(paths: string[]) {
  if (paths.length === 0) return
  const { error } = await supabase.storage.from(MATERIALS_BUCKET).remove(paths)
  if (error) console.warn('Não deu para apagar arquivos do Storage', error)
}

export async function fetchMaterials(courseId: string): Promise<Material[]> {
  const { data, error } = await supabase
    .from('materials')
    .select('*')
    .eq('course_id', courseId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function createLinkMaterial(values: {
  course_id: string
  title: string
  url: string
}): Promise<Material> {
  const { data, error } = await supabase
    .from('materials')
    .insert({ ...values, kind: 'link' })
    .select()
    .single()
  if (error) throw error
  return data
}

/** Envia o arquivo para "<user_id>/<course_id>/..." e cria o material. */
export async function uploadMaterial(
  userId: string,
  courseId: string,
  file: File,
): Promise<Material> {
  const path = storagePath(userId, courseId, file.name, crypto.randomUUID())
  const { error: uploadError } = await supabase.storage
    .from(MATERIALS_BUCKET)
    .upload(path, file, { contentType: file.type || undefined, upsert: false })
  if (uploadError) throw uploadError
  const { data, error } = await supabase
    .from('materials')
    .insert({
      course_id: courseId,
      kind: 'arquivo',
      title: fileTitle(file.name),
      storage_path: path,
      mime_type: file.type || null,
      size_bytes: file.size,
    })
    .select()
    .single()
  if (error) {
    await removeFiles([path])
    throw error
  }
  return data
}

export async function renameMaterial(id: string, title: string): Promise<void> {
  const { error } = await supabase.from('materials').update({ title }).eq('id', id)
  if (error) throw error
}

export async function deleteMaterial(material: Material): Promise<void> {
  const { error } = await supabase.from('materials').delete().eq('id', material.id)
  if (error) throw error
  if (material.storage_path) await removeFiles([material.storage_path])
}

/** Link temporário (5 min) para abrir um arquivo do bucket privado. */
export async function materialFileUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(MATERIALS_BUCKET).createSignedUrl(path, 300)
  if (error) throw error
  return data.signedUrl
}

export async function createGrade(values: NewGrade): Promise<Grade> {
  const { data, error } = await supabase.from('grades').insert(values).select().single()
  if (error) throw error
  return data
}

export async function updateGrade(id: string, changes: GradeChanges): Promise<void> {
  const { error } = await supabase.from('grades').update(changes).eq('id', id)
  if (error) throw error
}

export async function deleteGrade(id: string): Promise<void> {
  const { error } = await supabase.from('grades').delete().eq('id', id)
  if (error) throw error
}

// ------------------------------------------------------------------- prazos

export type DeadlineWithItem = CourseDeadline & {
  items: {
    id: string
    title: string
    date: string | null
    start_time: string | null
    reminder_minutes: number | null
    extra_reminder_minutes: number[] | null
    item_completions: { occurrence_date: string }[]
  } | null
  courses: Pick<Course, 'id' | 'name' | 'code' | 'color'> | null
}

const DEADLINE_SELECT =
  '*, items(id, title, date, start_time, reminder_minutes, extra_reminder_minutes, item_completions(occurrence_date)), courses(id, name, code, color)'

/** Prazos de todas as disciplinas (ou de uma só). */
export async function fetchDeadlines(courseId?: string): Promise<DeadlineWithItem[]> {
  let query = supabase.from('course_deadlines').select(DEADLINE_SELECT)
  if (courseId) query = query.eq('course_id', courseId)
  const { data, error } = await query
  if (error) throw error
  return data
}

export type NewDeadline = {
  courseId: string
  title: string
  kind: DeadlineKind
  date: string
  startTime: string | null
  notes: string | null
  /** Dias antes para lembrar (0 = no dia). */
  remindDays: number[]
}

/** Cria o item na agenda e o prazo de uma vez (no banco). */
export async function createDeadline(v: NewDeadline): Promise<CourseDeadline> {
  const { data, error } = await supabase.rpc('create_course_deadline', {
    p_course_id: v.courseId,
    p_title: v.title,
    p_date: v.date,
    p_kind: v.kind,
    p_remind_days: v.remindDays,
    ...(v.startTime ? { p_start_time: v.startTime } : {}),
    ...(v.notes ? { p_notes: v.notes } : {}),
  })
  if (error) throw error
  return data
}

/** Exclui o prazo; o banco tira o item da agenda junto. */
export async function deleteDeadline(id: string): Promise<void> {
  const { error } = await supabase.from('course_deadlines').delete().eq('id', id)
  if (error) throw error
}

// ------------------------------------------------------------------- caderno

const PAGE_META = 'id, course_id, title, tag, page_date, position, updated_at'

/** Páginas da disciplina na ordem do caderno, sem o conteúdo. */
export async function fetchPages(courseId: string): Promise<NotebookPageMeta[]> {
  const { data, error } = await supabase
    .from('notebook_pages')
    .select(PAGE_META)
    .eq('course_id', courseId)
    .order('position')
    .order('created_at')
  if (error) throw error
  return data
}

/** Uma página com o documento. */
export async function fetchPage(id: string): Promise<NotebookPage | null> {
  const { data, error } = await supabase
    .from('notebook_pages')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function createPage(courseId: string, position: number): Promise<NotebookPageMeta> {
  const { data, error } = await supabase
    .from('notebook_pages')
    .insert({ course_id: courseId, position })
    .select(PAGE_META)
    .single()
  if (error) throw error
  return data
}

/** Salva mudanças da página e devolve a hora da edição. */
export async function updatePage(
  id: string,
  changes: NotebookPageChanges,
): Promise<{ updated_at: string }> {
  const { data, error } = await supabase
    .from('notebook_pages')
    .update(changes)
    .eq('id', id)
    .select('updated_at')
    .single()
  if (error) throw error
  return data
}

/** Grava a nova ordem das páginas (só as que mudaram de posição). */
export async function setPagePositions(changes: { id: string; position: number }[]): Promise<void> {
  const results = await Promise.all(
    changes.map((c) =>
      supabase.from('notebook_pages').update({ position: c.position }).eq('id', c.id),
    ),
  )
  const failed = results.find((r) => r.error)
  if (failed?.error) throw failed.error
}

export async function deletePage(id: string): Promise<void> {
  const { error } = await supabase.from('notebook_pages').delete().eq('id', id)
  if (error) throw error
}

export type SearchResult = {
  id: string
  course_id: string
  course_name: string
  course_code: string | null
  course_color: string
  title: string
  tag: NotebookTag | null
  page_date: string
  updated_at: string
  /** Trecho com os termos achados entre ⟦ e ⟧. */
  snippet: string
}

/** Busca nas páginas de todas as disciplinas (texto e/ou etiqueta). */
export async function searchNotebook(
  query: string,
  tag: NotebookTag | null,
): Promise<SearchResult[]> {
  const { data, error } = await supabase.rpc('search_notebook', {
    p_query: query,
    ...(tag ? { p_tag: tag } : {}),
  })
  if (error) throw error
  return data
}
