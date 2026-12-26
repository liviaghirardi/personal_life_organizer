import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays, type ISODate } from '../../lib/dates'
import type { NewWeeklyReview } from '../../lib/db'
import { itemKeys } from '../items/hooks'
import * as api from './api'

export const reviewKeys = {
  all: ['weekly-reviews'] as const,
  week: (monday: ISODate) => ['weekly-reviews', monday] as const,
  reminder: ['weekly-reviews', 'reminder'] as const,
}

/** A revisão da semana e a da anterior (de onde vêm as prioridades desta). */
export function useWeeklyReview(monday: ISODate) {
  return useQuery({
    queryKey: reviewKeys.week(monday),
    queryFn: async () => {
      const previous = addDays(monday, -7)
      const list = await api.fetchWeeklyReviews([previous, monday])
      return {
        current: list.find((r) => r.week_start === monday) ?? null,
        previous: list.find((r) => r.week_start === previous) ?? null,
      }
    },
  })
}

export function useWeeklyReminder() {
  return useQuery({ queryKey: reviewKeys.reminder, queryFn: api.fetchWeeklyReminder })
}

/** O lembrete é um item da agenda, e salvar a revisão o conclui: a agenda atualiza junto. */
function useReviewMutation<T, R>(fn: (vars: T) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: reviewKeys.all }),
        qc.invalidateQueries({ queryKey: itemKeys.all }),
        qc.invalidateQueries({ queryKey: itemKeys.completionsAll }),
      ]),
  })
}

export function useSaveWeeklyReview() {
  return useReviewMutation((values: NewWeeklyReview) => api.saveWeeklyReview(values))
}

export function useEnableWeeklyReminder() {
  return useReviewMutation((first: ISODate) => api.enableWeeklyReminder(first))
}

export function useDisableWeeklyReminder() {
  return useReviewMutation((itemId: string) => api.disableWeeklyReminder(itemId))
}
