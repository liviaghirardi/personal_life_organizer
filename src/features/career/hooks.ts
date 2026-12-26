import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CareerFeedbackChanges, NewCareerFeedback } from '../../lib/db'
import * as api from './api'

export const careerKeys = {
  all: ['career'] as const,
  feedbacks: ['career', 'feedbacks'] as const,
}

export function useFeedbacks() {
  return useQuery({ queryKey: careerKeys.feedbacks, queryFn: api.fetchFeedbacks })
}

function useCareerMutation<T, R>(fn: (vars: T) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: careerKeys.all }),
  })
}

export function useCreateFeedback() {
  return useCareerMutation((values: NewCareerFeedback) => api.createFeedback(values))
}

export function useUpdateFeedback() {
  return useCareerMutation(({ id, changes }: { id: string; changes: CareerFeedbackChanges }) =>
    api.updateFeedback(id, changes),
  )
}

export function useDeleteFeedback() {
  return useCareerMutation((id: string) => api.deleteFeedback(id))
}
