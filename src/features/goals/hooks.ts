import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { todayISO } from '../../lib/dates'
import type { GoalChanges } from '../../lib/db'
import * as financeApi from '../finance/api'
import { goalProgress } from '../finance/finance'
import { financeKeys } from '../finance/hooks'
import { useBooks } from '../library/hooks'
import { usePin } from '../pin/hooks'
import * as api from './api'
import { type GoalState, goalStates, type GoalWithCheckins, periodBounds } from './goals'

const goalKeys = {
  all: ['goals'] as const,
  year: (year: number) => ['goals', 'ano', year] as const,
  yearOf: (id: string) => ['goals', 'ano-de', id] as const,
  habits: (list: api.HabitCountInput[]) => ['goals', 'habitos', list] as const,
}

export function useGoals(year: number | null | undefined) {
  return useQuery({
    queryKey: goalKeys.year(year ?? 0),
    queryFn: () => api.fetchGoals(year ?? 0),
    enabled: typeof year === 'number',
  })
}

export function useGoalYear(id: string) {
  return useQuery({ queryKey: goalKeys.yearOf(id), queryFn: () => api.fetchGoalYear(id) })
}

/** Metas do Financeiro com o saldo; não busca nem devolve nada com o PIN fechado. */
export function useFinancialProgress(wanted: boolean) {
  const { locked } = usePin()
  const enabled = wanted && !locked
  const goals = useQuery({
    queryKey: financeKeys.goals,
    queryFn: financeApi.fetchGoals,
    enabled,
  })
  const movements = useQuery({
    queryKey: financeKeys.reserveMovements,
    queryFn: financeApi.fetchReserveMovements,
    enabled,
  })
  return {
    locked,
    data:
      enabled && goals.data && movements.data
        ? goalProgress(goals.data, movements.data, todayISO())
        : undefined,
  }
}

/** Progresso de cada meta, juntando hábitos, leituras e finanças. */
export function useGoalStates(goals: GoalWithCheckins[]): Map<string, GoalState> {
  const books = useBooks()
  const finances = useFinancialProgress(goals.some((g) => g.source === 'financeiro'))
  const habits = goals.flatMap((g) =>
    g.source === 'habito' && g.habit_item_id
      ? [{ goalId: g.id, habitId: g.habit_item_id, ...periodBounds(g) }]
      : [],
  )
  const habitCounts = useQuery({
    queryKey: goalKeys.habits(habits),
    queryFn: () => api.fetchHabitCounts(habits),
    enabled: habits.length > 0,
    // Hábitos são marcados em outras telas: confere sempre que esta abre.
    refetchOnMount: 'always',
  })
  return goalStates(goals, {
    books: books.data,
    habitCounts: habitCounts.data,
    finances: finances.data,
    financeLocked: finances.locked,
  })
}

function useGoalMutation<V>(fn: (vars: V) => Promise<void>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: goalKeys.all }),
  })
}

export const useCreateGoal = () => useGoalMutation(api.createGoal)
export const useUpdateGoal = () =>
  useGoalMutation(({ id, changes }: { id: string; changes: GoalChanges }) =>
    api.updateGoal(id, changes),
  )
export const useDeleteGoal = () => useGoalMutation(api.deleteGoal)
export const useCreateCheckin = () => useGoalMutation(api.createCheckin)
export const useDeleteCheckin = () => useGoalMutation(api.deleteCheckin)
