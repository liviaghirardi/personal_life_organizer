import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { NewPracticeCourse, NewPracticeLog, PracticeCourseChanges } from '../../lib/db'
import type { ISODate } from '../../lib/dates'
import * as api from './api'

export const practiceKeys = {
  all: ['practice'] as const,
  courses: ['practice', 'courses'] as const,
  logs: (from: ISODate) => ['practice', 'logs', from] as const,
}

export function usePracticeCourses() {
  return useQuery({ queryKey: practiceKeys.courses, queryFn: api.fetchPracticeCourses })
}

/** Registros desde `from`; a aba e a visão geral pedem o mesmo dia e dividem o cache. */
export function usePracticeLogs(from: ISODate) {
  return useQuery({
    queryKey: practiceKeys.logs(from),
    queryFn: () => api.fetchPracticeLogs(from),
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

export function useCreatePracticeLog() {
  return usePracticeMutation((values: NewPracticeLog) => api.createPracticeLog(values))
}

export function useDeletePracticeLog() {
  return usePracticeMutation((id: string) => api.deletePracticeLog(id))
}
