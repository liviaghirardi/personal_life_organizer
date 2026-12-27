import { useQuery } from '@tanstack/react-query'
import type { ISODate } from '../../lib/dates'
import * as financeApi from '../finance/api'
import type { MonthKey } from '../finance/finance'
import { financeKeys } from '../finance/hooks'
import { itemKeys } from '../items/hooks'
import * as itemsApi from '../items/api'
import { useBooks } from '../library/hooks'
import { usePin } from '../pin/hooks'
import { type HabitDays, habitWindow, monthStars, type Star } from './achievements'
import * as api from './api'

/** Metas do Financeiro: escondidas pelo PIN, ou que não deu para conferir. */
type FinanceNote = 'locked' | 'failed' | null

export type MonthStars = {
  /** undefined enquanto carrega. */
  stars: Star[] | undefined
  isError: boolean
  retry: () => void
  financeNote: FinanceNote
}

export function useMonthStars(month: MonthKey, today: ISODate): MonthStars {
  const { locked } = usePin()
  const goals = useQuery({
    queryKey: ['goals', 'todas'],
    queryFn: api.fetchAllGoals,
  })
  const books = useBooks()
  const items = useQuery({
    queryKey: itemKeys.list({ includeArchived: true }),
    queryFn: () => itemsApi.fetchItems({ includeArchived: true }),
  })
  const habits = (items.data ?? []).filter((i) => i.kind === 'habito')
  const habitIds = habits.map((h) => h.id).sort()
  const window = habitWindow(month, today)
  const days = useQuery({
    queryKey: ['achievements', 'habit-days', habitIds, window],
    queryFn: () => api.fetchHabitDays(habitIds, window),
    enabled: habitIds.length > 0,
    // Hábitos são marcados em outras telas: confere sempre que esta abre.
    refetchOnMount: 'always',
  })

  const linkedIds = (goals.data ?? []).flatMap((g) => g.financial_goal_id ?? []).sort()
  const readFinances = linkedIds.length > 0 && !locked
  const financialGoals = useQuery({
    queryKey: financeKeys.goals,
    queryFn: financeApi.fetchGoals,
    enabled: readFinances,
  })
  const movements = useQuery({
    // Sob "finance": nunca é guardado no aparelho.
    queryKey: [...financeKeys.all, 'goal-movements', linkedIds],
    queryFn: () => api.fetchFinancialMovements(linkedIds),
    enabled: readFinances,
  })
  const financeFailed = readFinances && (financialGoals.isError || movements.isError)
  const financeLoading =
    readFinances && !financeFailed && (financialGoals.isLoading || movements.isLoading)

  const failed = [goals, books, items, days].filter((q) => q.isError)
  const ready =
    goals.data &&
    books.data &&
    items.data &&
    (days.data || habitIds.length === 0) &&
    !financeLoading

  return {
    stars: ready
      ? monthStars(month, today, {
          goals: goals.data,
          books: books.data,
          habits,
          habitDays: groupDays(days.data ?? []),
          finances:
            readFinances && financialGoals.data && movements.data
              ? { goals: financialGoals.data, movements: movements.data }
              : null,
        })
      : undefined,
    isError: failed.length > 0,
    retry: () => failed.forEach((q) => void q.refetch()),
    financeNote:
      linkedIds.length === 0 ? null : locked ? 'locked' : financeFailed ? 'failed' : null,
  }
}

function groupDays(list: api.HabitDay[]): HabitDays {
  const days: HabitDays = new Map()
  for (const { item_id, occurrence_date } of list) {
    const set = days.get(item_id) ?? new Set()
    days.set(item_id, set.add(occurrence_date))
  }
  return days
}
