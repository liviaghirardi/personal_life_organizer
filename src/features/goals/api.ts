import type { ISODate } from '../../lib/dates'
import type { GoalChanges, NewGoal, NewGoalCheckin } from '../../lib/db'
import { supabase } from '../../lib/supabase'
import type { GoalWithCheckins } from './goals'

/** Metas do ano e dos meses dele, com os check-ins. */
export async function fetchGoals(year: number): Promise<GoalWithCheckins[]> {
  const { data, error } = await supabase
    .from('goals')
    .select('*, goal_checkins(*)')
    .gte('period_start', `${year}-01-01`)
    .lte('period_start', `${year}-12-31`)
    .order('position')
  if (error) throw error
  return data
}

/** O ano de uma meta; null se ela não existir. */
export async function fetchGoalYear(id: string): Promise<number | null> {
  const { data, error } = await supabase
    .from('goals')
    .select('period_start')
    .eq('id', id)
    .maybeSingle()
  // Um endereço que não é um id também é "não encontrada".
  if (error?.code === '22P02') return null
  if (error) throw error
  return data ? Number(data.period_start.slice(0, 4)) : null
}

export type HabitCountInput = { goalId: string; habitId: string; from: ISODate; to: ISODate }

/** Quantas vezes cada hábito foi feito no período da meta (contado no banco). */
export async function fetchHabitCounts(list: HabitCountInput[]): Promise<Record<string, number>> {
  const counts = await Promise.all(
    list.map(async ({ goalId, habitId, from, to }) => {
      const { count, error } = await supabase
        .from('item_completions')
        .select('id', { count: 'exact', head: true })
        .eq('item_id', habitId)
        .gte('occurrence_date', from)
        .lte('occurrence_date', to)
      if (error) throw error
      return [goalId, count ?? 0] as const
    }),
  )
  return Object.fromEntries(counts)
}

export async function createGoal(values: NewGoal): Promise<void> {
  const { error } = await supabase.from('goals').insert(values)
  if (error) throw error
}

export async function updateGoal(id: string, changes: GoalChanges): Promise<void> {
  const { error } = await supabase.from('goals').update(changes).eq('id', id)
  if (error) throw error
}

/** Exclui a meta e os check-ins; as metas do mês ligadas continuam. */
export async function deleteGoal(id: string): Promise<void> {
  const { error } = await supabase.from('goals').delete().eq('id', id)
  if (error) throw error
}

export async function createCheckin(values: NewGoalCheckin): Promise<void> {
  const { error } = await supabase.from('goal_checkins').insert(values)
  if (error) throw error
}

export async function deleteCheckin(id: string): Promise<void> {
  const { error } = await supabase.from('goal_checkins').delete().eq('id', id)
  if (error) throw error
}
