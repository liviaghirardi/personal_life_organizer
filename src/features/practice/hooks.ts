import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  NewPracticeCourse,
  NewPracticeLog,
  PracticeCourseChanges,
  PracticeLog,
} from '../../lib/db'
import { type ISODate, todayISO } from '../../lib/dates'
import { newId, offlineAction, useOfflineAction } from '../../lib/offline/actions'
import { offlineSeed } from '../../lib/offline/seed'
import * as api from './api'

export const practiceKeys = {
  all: ['practice'] as const,
  courses: ['practice', 'courses'] as const,
  logsAll: ['practice', 'logs'] as const,
  logs: (from: ISODate) => ['practice', 'logs', from] as const,
}

export function usePracticeCourses() {
  return useQuery({ queryKey: practiceKeys.courses, queryFn: api.fetchPracticeCourses })
}

/** Registros desde `from`; a aba e a visão geral pedem o mesmo dia e dividem o cache. */
export function usePracticeLogs(from: ISODate) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: practiceKeys.logs(from),
    queryFn: () => api.fetchPracticeLogs(from),
    ...offlineSeed<PracticeLog>(
      qc,
      practiceKeys.logsAll,
      (log) => log.practiced_on >= from,
      (log) => log.id,
    ),
  })
}

function usePracticeMutation<T, R>(fn: (vars: T) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: practiceKeys.all }),
  })
}

export function useCreatePracticeCourse() {
  return usePracticeMutation((values: NewPracticeCourse) => api.createPracticeCourse(values))
}

export function useUpdatePracticeCourse() {
  return usePracticeMutation(({ id, changes }: { id: string; changes: PracticeCourseChanges }) =>
    api.updatePracticeCourse(id, changes),
  )
}

export function useDeletePracticeCourse() {
  return usePracticeMutation((id: string) => api.deletePracticeCourse(id))
}

type LogLists = [readonly unknown[], PracticeLog[] | undefined][]

async function patchLogs(
  qc: QueryClient,
  patch: (list: PracticeLog[], from: ISODate) => PracticeLog[],
): Promise<LogLists> {
  await qc.cancelQueries({ queryKey: practiceKeys.logsAll })
  const before = qc.getQueriesData<PracticeLog[]>({ queryKey: practiceKeys.logsAll })
  for (const [key, list] of before)
    if (list) qc.setQueryData<PracticeLog[]>(key, patch(list, key[2] as ISODate))
  return before
}

const createLog = offlineAction('practice.log', {
  run: (values: NewPracticeLog) => api.createPracticeLog(values),
  label: () => 'um registro de prática',
  onMutate: (values, { client }) => {
    const log: PracticeLog = {
      id: values.id ?? newId(),
      user_id: '',
      course_id: values.course_id,
      practiced_on: values.practiced_on ?? todayISO(),
      minutes: values.minutes ?? null,
      lessons: values.lessons ?? null,
      note: values.note ?? null,
      created_at: new Date().toISOString(),
    }
    return patchLogs(client, (list, from) =>
      log.practiced_on >= from
        ? [log, ...list].sort((a, b) => b.practiced_on.localeCompare(a.practiced_on))
        : list,
    )
  },
  onError: (_err, _vars, before, { client }) =>
    before?.forEach(([key, list]) => client.setQueryData(key, list)),
  onSettled: (_data, _err, _vars, _ctx, { client }) =>
    client.invalidateQueries({ queryKey: practiceKeys.all }),
})

export function useCreatePracticeLog() {
  const action = useOfflineAction(createLog)
  return {
    ...action,
    mutateAsync: (values: NewPracticeLog) => action.mutateAsync({ id: newId(), ...values }),
  }
}

const deleteLog = offlineAction('practice.delete-log', {
  run: (id: string) => api.deletePracticeLog(id),
  label: () => 'a exclusão de um registro de prática',
  onMutate: (id, { client }) => patchLogs(client, (list) => list.filter((l) => l.id !== id)),
  onError: (_err, _vars, before, { client }) =>
    before?.forEach(([key, list]) => client.setQueryData(key, list)),
  onSettled: (_data, _err, _vars, _ctx, { client }) =>
    client.invalidateQueries({ queryKey: practiceKeys.all }),
})

export function useDeletePracticeLog() {
  return useOfflineAction(deleteLog)
}
