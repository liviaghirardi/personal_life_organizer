import type { ISODate } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import type { GoalWithCheckins } from '../goals/goals'
import type { FinancialMovement } from './achievements'

/** O servidor devolve no máximo isto por vez. */
const PAGE = 1000

/** Lê todas as páginas de uma consulta com ordem fixa. */
async function everyPage<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1)
    if (error) throw error
    if (!data?.length) return rows
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

/** Metas de todos os anos: uma pode ser alcançada fora do período dela. */
export function fetchAllGoals(): Promise<GoalWithCheckins[]> {
  return everyPage((from, to) =>
    supabase.from('goals').select('*, goal_checkins(*)').order('id').range(from, to),
  )
}

export type HabitDay = { item_id: string; occurrence_date: ISODate }

export function fetchHabitDays(
  habitIds: string[],
  period: { from: ISODate; to: ISODate },
): Promise<HabitDay[]> {
  return everyPage((from, to) =>
    supabase
      .from('item_completions')
      .select('item_id, occurrence_date')
      .in('item_id', habitIds)
      .gte('occurrence_date', period.from)
      .lte('occurrence_date', period.to)
      .order('id')
      .range(from, to),
  )
}

/** Aportes e resgates das metas do Financeiro, com o dia. */
export function fetchFinancialMovements(goalIds: string[]): Promise<FinancialMovement[]> {
  return everyPage((from, to) =>
    supabase
      .from('transactions')
      .select('goal_id, kind, amount, occurred_on')
      .eq('is_reserve', true)
      .in('goal_id', goalIds)
      .order('id')
      .range(from, to),
  )
}
