import {
  onlineManager,
  type QueryClient,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useCallback } from 'react'
import { todayISO } from '../../lib/dates'
import type {
  ContestChanges,
  CourseChanges,
  GradeChanges,
  Material,
  NewContest,
  NewCourse,
  NewGrade,
  NewQuestionLog,
  NotebookPage,
  NotebookPageChanges,
  NotebookPageMeta,
  NotebookTag,
  QuestionLog,
} from '../../lib/db'
import { newId, OFFLINE_KEY, offlineAction, useOfflineAction } from '../../lib/offline/actions'
import * as itemsApi from '../items/api'
import { itemKeys } from '../items/hooks'
import * as api from './api'
import type { AdjustMode, AdjustOptions, ContestDetail, CourseWithGrades } from './api'

export const contestKeys = {
  all: ['contests'] as const,
  list: ['contests', 'list'] as const,
  detail: (id: string) => ['contests', 'detail', id] as const,
  questions: (contestId: string) => ['contests', 'questions', contestId] as const,
  lastAdjustment: (contestId: string) => ['contests', 'last-adjustment', contestId] as const,
}

export function useContests() {
  return useQuery({ queryKey: contestKeys.list, queryFn: api.fetchContests })
}

export function useContest(id: string) {
  return useQuery({ queryKey: contestKeys.detail(id), queryFn: () => api.fetchContest(id) })
}

/** Vários concursos inteiros; divide o cache com a página de cada um. */
export function useContestDetails(ids: string[]) {
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: contestKeys.detail(id),
      queryFn: () => api.fetchContest(id),
    })),
  })
}

/** Mutação que, ao terminar, atualiza a lista e o concurso aberto. */
function useContestMutation<V, R>(fn: (vars: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: contestKeys.all }),
  })
}

export function useCreateContest() {
  return useContestMutation((values: NewContest) => api.createContest(values))
}

export function useUpdateContest() {
  return useContestMutation(({ id, changes }: { id: string; changes: ContestChanges }) =>
    api.updateContest(id, changes),
  )
}

export function useDeleteContest() {
  return useContestMutation((id: string) => api.deleteContest(id))
}

export function useCreateSubject() {
  return useContestMutation(
    ({ contestId, name, position }: { contestId: string; name: string; position: number }) =>
      api.createSubject(contestId, name, position),
  )
}

export function useRenameSubject() {
  return useContestMutation(({ id, name }: { id: string; name: string }) =>
    api.renameSubject(id, name),
  )
}

export function useDeleteSubject() {
  return useContestMutation((id: string) => api.deleteSubject(id))
}

export function useCreateTopics() {
  return useContestMutation(
    ({ subjectId, titles, position }: { subjectId: string; titles: string[]; position: number }) =>
      api.createTopics(subjectId, titles, position),
  )
}

export function useDeleteTopic() {
  return useContestMutation((id: string) => api.deleteTopic(id))
}

export function useRenameTopic() {
  return useContestMutation(({ id, title }: { id: string; title: string }) =>
    api.renameTopic(id, title),
  )
}

/** Atualiza tudo o que as revisões tocam: concursos, agenda e conclusões. */
function invalidateStudyAndAgenda(qc: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: contestKeys.all }),
    qc.invalidateQueries({ queryKey: itemKeys.all }),
    qc.invalidateQueries({ queryKey: itemKeys.completionsAll }),
  ])
}

type StudiedVars = { contestId: string; id: string; studiedOn: string | null }

const setTopicStudied = offlineAction('studies.topic', {
  run: ({ id, studiedOn }: StudiedVars) => api.setTopicStudied(id, studiedOn),
  label: () => 'marcar um tópico como estudado',
  onMutate: async ({ contestId, id, studiedOn }, { client: qc }) => {
    const key = contestKeys.detail(contestId)
    await qc.cancelQueries({ queryKey: key })
    const previous = qc.getQueryData<ContestDetail | null>(key)
    if (previous) {
      qc.setQueryData<ContestDetail>(key, {
        ...previous,
        contest_subjects: previous.contest_subjects.map((s) => ({
          ...s,
          contest_topics: s.contest_topics.map((t) =>
            t.id === id ? { ...t, studied_on: studiedOn } : t,
          ),
        })),
      })
    }
    return previous
  },
  onError: (_err, { contestId }, previous, { client }) =>
    client.setQueryData(contestKeys.detail(contestId), previous),
  onSettled: (_data, _err, _vars, _ctx, { client }) => invalidateStudyAndAgenda(client),
})

/**
 * Marca (dia) ou desmarca (null) um tópico como estudado. A caixa responde na
 * hora; o banco cria ou remarca as revisões de 1, 7 e 30 dias na agenda.
 */
export function useSetTopicStudied() {
  return useOfflineAction(setTopicStudied)
}

/** Marca ou desmarca uma revisão como feita (é um item da agenda). */
export function useToggleReview() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ itemId, date, done }: { itemId: string; date: string; done: boolean }) =>
      done
        ? itemsApi.completeOccurrence(itemId, date)
        : itemsApi.uncompleteOccurrence(itemId, date),
    onSettled: () => invalidateStudyAndAgenda(qc),
  })
}

// ------------------------------------------------------------------- cronograma

type DayVars = { topicId: string; reviewItemId: string | null; date: string | null }

/** Muda o dia de um estudo ou de uma revisão; null tira o estudo do cronograma. */
export function useChangeStudyDay() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ topicId, reviewItemId, date }: DayVars) => {
      if (reviewItemId) await itemsApi.updateItem(reviewItemId, { date })
      else await api.planTopic(topicId, date)
    },
    onSettled: () => invalidateStudyAndAgenda(qc),
  })
}

export function useLastAdjustment(contestId: string) {
  return useQuery({
    queryKey: contestKeys.lastAdjustment(contestId),
    queryFn: () => api.fetchLastAdjustment(contestId),
  })
}

type AdjustVars = { mode: AdjustMode; options: AdjustOptions }

/** Prévia do reajuste: só calcula, não muda nada. */
export function usePreviewSchedule(contestId: string) {
  return useMutation({
    mutationFn: ({ mode, options }: AdjustVars) =>
      api.adjustSchedule(contestId, mode, options, false),
  })
}

/** Aplica o reajuste e atualiza concurso, agenda e o "desfazer". */
export function useApplySchedule(contestId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ mode, options }: AdjustVars) =>
      api.adjustSchedule(contestId, mode, options, true),
    onSettled: () => invalidateStudyAndAgenda(qc),
  })
}

export function useUndoAdjustment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.undoAdjustment(id),
    onSettled: () => invalidateStudyAndAgenda(qc),
  })
}

export function useDeleteDayOff() {
  return useContestMutation((id: string) => api.deleteDayOff(id))
}

// ------------------------------------------------------------------- questões

export function useQuestionLogs(contestId: string, subjectIds: string[]) {
  return useQuery({
    queryKey: [...contestKeys.questions(contestId), subjectIds],
    queryFn: () => api.fetchQuestionLogs(subjectIds),
  })
}

type LogVars = { contestId: string; values: NewQuestionLog }

const logQuestions = offlineAction('studies.questions', {
  run: ({ values }: LogVars) => api.createQuestionLog(values),
  label: () => 'um registro de questões',
  onMutate: async ({ contestId, values }, { client: qc }) => {
    const key = contestKeys.questions(contestId)
    await qc.cancelQueries({ queryKey: key })
    const snapshot = qc.getQueriesData<QuestionLog[]>({ queryKey: key })
    const optimistic: QuestionLog = {
      id: values.id ?? newId(),
      user_id: '',
      subject_id: values.subject_id,
      topic_id: values.topic_id ?? null,
      logged_on: values.logged_on ?? todayISO(),
      correct: values.correct ?? 0,
      wrong: values.wrong ?? 0,
      source: values.source ?? null,
      created_at: new Date().toISOString(),
    }
    qc.setQueriesData<QuestionLog[]>({ queryKey: key }, (old) => (old ? [optimistic, ...old] : old))
    return snapshot
  },
  onError: (_err, _vars, snapshot, { client }) =>
    snapshot?.forEach(([k, data]) => client.setQueryData(k, data)),
  onSettled: (_data, _err, { contestId }, _ctx, { client }) =>
    client.invalidateQueries({ queryKey: contestKeys.questions(contestId) }),
})

/**
 * Registrar questões: entra na hora na tela (otimista) e confirma com o banco.
 * Devolve o registro confirmado ou undefined, se ficou para enviar depois.
 */
export function useLogQuestions(contestId: string) {
  const action = useOfflineAction(logQuestions)
  return {
    ...action,
    mutateAsync: (values: NewQuestionLog) =>
      action.mutateAsync({ contestId, values: { id: newId(), ...values } }),
  }
}

export function useDeleteQuestionLog(contestId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteQuestionLog(id),
    onSettled: () => qc.invalidateQueries({ queryKey: contestKeys.questions(contestId) }),
  })
}

// ------------------------------------------------------------------- faculdade

export const courseKeys = {
  all: ['courses'] as const,
  list: ['courses', 'list'] as const,
  detail: (id: string) => ['courses', 'detail', id] as const,
}

export function useCourses() {
  return useQuery({ queryKey: courseKeys.list, queryFn: api.fetchCourses })
}

export function useCourse(id: string) {
  return useQuery({ queryKey: courseKeys.detail(id), queryFn: () => api.fetchCourse(id) })
}

/** Mutação que, ao terminar, atualiza a lista e a disciplina aberta. */
function useCourseMutation<V, R>(fn: (vars: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: courseKeys.all }),
  })
}

export function useCreateCourse() {
  return useCourseMutation((values: NewCourse) => api.createCourse(values))
}

export function useUpdateCourse() {
  return useCourseMutation(({ id, changes }: { id: string; changes: CourseChanges }) =>
    api.updateCourse(id, changes),
  )
}

export function useDeleteCourse() {
  return useCourseMutation((id: string) => api.deleteCourse(id))
}

export function useCreateGrade() {
  return useCourseMutation((values: NewGrade) => api.createGrade(values))
}

export function useDeleteGrade() {
  return useCourseMutation((id: string) => api.deleteGrade(id))
}

/**
 * Altera uma nota. A média na tela muda na hora (otimista) e volta atrás se
 * o banco recusar.
 */
export function useUpdateGrade(courseId: string) {
  const qc = useQueryClient()
  const key = courseKeys.detail(courseId)
  return useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: GradeChanges }) =>
      api.updateGrade(id, changes),
    onMutate: async ({ id, changes }) => {
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<CourseWithGrades | null>(key)
      if (previous) {
        qc.setQueryData<CourseWithGrades>(key, {
          ...previous,
          grades: previous.grades.map((g) => (g.id === id ? { ...g, ...changes } : g)),
        })
      }
      return previous
    },
    onError: (_err, _vars, previous) => qc.setQueryData(key, previous),
    onSettled: () => qc.invalidateQueries({ queryKey: courseKeys.all }),
  })
}

// ------------------------------------------------------------------- prazos

/**
 * Dentro de "items": editar ou excluir o item na agenda já atualiza os prazos.
 */
export const deadlineKeys = {
  all: [...itemKeys.all, 'course_deadlines'] as const,
  list: (courseId?: string) => [...itemKeys.all, 'course_deadlines', courseId ?? 'todas'] as const,
}

export function useDeadlines(courseId?: string) {
  return useQuery({
    queryKey: deadlineKeys.list(courseId),
    queryFn: () => api.fetchDeadlines(courseId),
  })
}

/** Prazos são itens da agenda: atualiza os prazos, a agenda e as conclusões. */
function invalidateDeadlinesAndAgenda(qc: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: deadlineKeys.all }),
    qc.invalidateQueries({ queryKey: itemKeys.all }),
    qc.invalidateQueries({ queryKey: itemKeys.completionsAll }),
  ])
}

export function useCreateDeadline() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: api.NewDeadline) => api.createDeadline(v),
    onSettled: () => invalidateDeadlinesAndAgenda(qc),
  })
}

export function useDeleteDeadline() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteDeadline(id),
    onSettled: () => invalidateDeadlinesAndAgenda(qc),
  })
}

/** Marca ou desmarca o prazo como feito (conclui o item da agenda). */
export function useToggleDeadline() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ itemId, date, done }: { itemId: string; date: string; done: boolean }) =>
      done
        ? itemsApi.completeOccurrence(itemId, date)
        : itemsApi.uncompleteOccurrence(itemId, date),
    onSettled: () => invalidateDeadlinesAndAgenda(qc),
  })
}

// ------------------------------------------------------------------- caderno

export const notebookKeys = {
  all: ['notebook'] as const,
  pages: (courseId: string) => ['notebook', 'pages', courseId] as const,
  page: (id: string) => ['notebook', 'page', id] as const,
  search: (query: string, tag: NotebookTag | null) => ['notebook', 'search', query, tag] as const,
}

/** Busca no caderno; só roda com texto ou etiqueta escolhidos. */
export function useNotebookSearch(query: string, tag: NotebookTag | null) {
  const q = query.trim()
  return useQuery({
    queryKey: notebookKeys.search(q, tag),
    queryFn: () => api.searchNotebook(q, tag),
    enabled: q.length > 0 || tag !== null,
    placeholderData: (previous) => previous,
  })
}

export function usePages(courseId: string) {
  return useQuery({
    queryKey: notebookKeys.pages(courseId),
    queryFn: () => api.fetchPages(courseId),
  })
}

/** Reabrir a página depois disso busca de novo: pode ter mudado em outro aparelho. */
const PAGE_STALE_MS = 5 * 60_000

/**
 * O documento de uma página. Não recarrega sozinho: o editor é a fonte de
 * verdade enquanto a página está aberta.
 */
export function usePage(id: string) {
  return useQuery({
    queryKey: notebookKeys.page(id),
    queryFn: () => api.fetchPage(id),
    staleTime: PAGE_STALE_MS,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}

export function useCreatePage(courseId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (position: number) => api.createPage(courseId, position),
    onSuccess: (page) =>
      qc.setQueryData<NotebookPageMeta[]>(notebookKeys.pages(courseId), (old) =>
        old ? [...old, page] : [page],
      ),
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: notebookKeys.pages(courseId) }),
        qc.invalidateQueries({ queryKey: [...notebookKeys.all, 'search'] }),
        qc.invalidateQueries({ queryKey: courseKeys.list }),
      ]),
  })
}

type SavePageVars = { courseId: string; id: string; changes: NotebookPageChanges }

function patchPageList(qc: QueryClient, vars: SavePageVars, patch: Partial<NotebookPageMeta>) {
  qc.setQueryData<NotebookPageMeta[]>(notebookKeys.pages(vars.courseId), (old) =>
    old?.map((p) => (p.id === vars.id ? { ...p, ...patch } : p)),
  )
}

const savePage = offlineAction('notebook.save', {
  run: ({ id, changes }: SavePageVars) => api.updatePage(id, changes),
  label: ({ changes }) => `a página ${changes.title ?? 'do caderno'}`,
  onMutate: (vars, { client }) => {
    const { title, tag, page_date } = vars.changes
    patchPageList(client, vars, {
      ...(title !== undefined ? { title } : {}),
      ...(tag !== undefined ? { tag } : {}),
      ...(page_date !== undefined ? { page_date } : {}),
    })
    // Reabrir a página, mesmo sem internet, mostra o que acabou de ser escrito.
    client.setQueryData<NotebookPage | null>(notebookKeys.page(vars.id), (old) =>
      old ? { ...old, ...vars.changes } : old,
    )
  },
  onSuccess: ({ updated_at }, vars, _ctx, { client }) => {
    patchPageList(client, vars, { updated_at })
    // A galeria mostra a última edição, e a busca precisa achar o texto novo.
    void client.invalidateQueries({ queryKey: courseKeys.list })
    void client.invalidateQueries({ queryKey: [...notebookKeys.all, 'search'] })
  },
})

/**
 * Tira da fila os salvamentos desta página que ainda não saíram e devolve o que
 * eles mudavam: escrever muito sem internet vira um envio só.
 */
function takeQueuedChanges(qc: QueryClient, pageId: string): NotebookPageChanges {
  const cache = qc.getMutationCache()
  let changes: NotebookPageChanges = {}
  for (const mutation of cache.findAll({ mutationKey: [OFFLINE_KEY, 'notebook.save'] })) {
    const vars = mutation.state.variables as SavePageVars | undefined
    if (mutation.state.status !== 'pending' || !mutation.state.isPaused || vars?.id !== pageId)
      continue
    changes = { ...changes, ...vars.changes }
    cache.remove(mutation)
  }
  return changes
}

/**
 * Salva mudanças de uma página (usado pelo salvamento automático). A lista
 * é atualizada na hora com o título, a etiqueta, a data e a hora da edição.
 */
export function useSavePage(courseId: string) {
  const qc = useQueryClient()
  const { mutateAsync: send } = useOfflineAction(savePage)
  const mutateAsync = useCallback(
    ({ id, changes }: { id: string; changes: NotebookPageChanges }) => {
      const queued = onlineManager.isOnline() ? {} : takeQueuedChanges(qc, id)
      return send({ courseId, id, changes: { ...queued, ...changes } })
    },
    [qc, send, courseId],
  )
  return { mutateAsync }
}

export function useMovePage(courseId: string) {
  const qc = useQueryClient()
  const key = notebookKeys.pages(courseId)
  return useMutation({
    mutationFn: ({
      changes,
    }: {
      order: NotebookPageMeta[]
      changes: { id: string; position: number }[]
    }) => api.setPagePositions(changes),
    onMutate: async ({ order }) => {
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<NotebookPageMeta[]>(key)
      qc.setQueryData(key, order)
      return previous
    },
    onError: (_err, _vars, previous) => qc.setQueryData(key, previous),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  })
}

export function useDeletePage(courseId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deletePage(id),
    onSuccess: (_data, id) => {
      qc.setQueryData<NotebookPageMeta[]>(notebookKeys.pages(courseId), (old) =>
        old?.filter((p) => p.id !== id),
      )
      qc.removeQueries({ queryKey: notebookKeys.page(id) })
    },
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: notebookKeys.pages(courseId) }),
        qc.invalidateQueries({ queryKey: [...notebookKeys.all, 'search'] }),
        qc.invalidateQueries({ queryKey: courseKeys.list }),
      ]),
  })
}

// ------------------------------------------------------------------ materiais

export const materialKeys = {
  all: ['materials'] as const,
  list: (courseId: string) => ['materials', courseId] as const,
}

export function useMaterials(courseId: string) {
  return useQuery({
    queryKey: materialKeys.list(courseId),
    queryFn: () => api.fetchMaterials(courseId),
  })
}

function useMaterialMutation<V, R>(courseId: string, fn: (vars: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: materialKeys.list(courseId) }),
  })
}

export function useUploadMaterial(courseId: string, userId: string) {
  return useMaterialMutation(courseId, (file: File) => api.uploadMaterial(userId, courseId, file))
}

export function useCreateLinkMaterial(courseId: string) {
  return useMaterialMutation(courseId, (values: { title: string; url: string }) =>
    api.createLinkMaterial({ ...values, course_id: courseId }),
  )
}

export function useRenameMaterial(courseId: string) {
  return useMaterialMutation(courseId, ({ id, title }: { id: string; title: string }) =>
    api.renameMaterial(id, title),
  )
}

export function useDeleteMaterial(courseId: string) {
  return useMaterialMutation(courseId, (material: Material) => api.deleteMaterial(material))
}
