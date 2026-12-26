import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ISODate } from '../../lib/dates'
import type {
  CareerCourse,
  CareerFeedbackChanges,
  NewCareerFeedback,
  NewSelfReview,
  SelfReviewChanges,
} from '../../lib/db'
import { itemKeys } from '../items/hooks'
import * as api from './api'

export const careerKeys = {
  all: ['career'] as const,
  feedbacks: ['career', 'feedbacks'] as const,
  courses: ['career', 'courses'] as const,
  selfReviews: ['career', 'self-reviews'] as const,
  reviewReminder: ['career', 'review-reminder'] as const,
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

// ------------------------------------------------------------------- autoavaliação mensal

export function useSelfReviews() {
  return useQuery({ queryKey: careerKeys.selfReviews, queryFn: api.fetchSelfReviews })
}

export function useReviewReminder() {
  return useQuery({ queryKey: careerKeys.reviewReminder, queryFn: api.fetchReviewReminder })
}

/** O lembrete é um item da agenda, e avaliar o mês o conclui: a agenda atualiza junto. */
function useReviewMutation<T, R>(fn: (vars: T) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: careerKeys.all }),
        qc.invalidateQueries({ queryKey: itemKeys.all }),
        qc.invalidateQueries({ queryKey: itemKeys.completionsAll }),
      ]),
  })
}

export function useCreateSelfReview() {
  return useReviewMutation((values: NewSelfReview) => api.createSelfReview(values))
}

export function useUpdateSelfReview() {
  return useReviewMutation(({ id, changes }: { id: string; changes: SelfReviewChanges }) =>
    api.updateSelfReview(id, changes),
  )
}

export function useDeleteSelfReview() {
  return useReviewMutation((id: string) => api.deleteSelfReview(id))
}

export function useEnableReviewReminder() {
  return useReviewMutation((first: ISODate) => api.enableReviewReminder(first))
}

export function useDisableReviewReminder() {
  return useReviewMutation((itemId: string) => api.disableReviewReminder(itemId))
}

// ------------------------------------------------------------------- cursos e certificados

export function useCareerCourses() {
  return useQuery({ queryKey: careerKeys.courses, queryFn: api.fetchCareerCourses })
}

export function useSaveCareerCourse() {
  return useCareerMutation((input: api.SaveCourseInput) => api.saveCareerCourse(input))
}

export function useDeleteCareerCourse() {
  return useCareerMutation((course: CareerCourse) => api.deleteCareerCourse(course))
}
