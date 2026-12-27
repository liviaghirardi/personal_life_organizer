import { addDays, type ISODate } from '../../lib/dates'
import type { Book, FinancialGoal, Item } from '../../lib/db'
import { type MonthKey, monthBounds, toCents } from '../finance/finance'
import { type GoalWithCheckins, periodBounds } from '../goals/goals'
import { isDaily, STREAK_LOOKBACK_DAYS } from '../habits/stats'
import { occurrencesBetween } from '../items/recurrence'

/**
 * As estrelas não ficam guardadas: são o que os registros mostram. Corrigir uma
 * data ou desfazer uma conclusão corrige a estrela junto.
 */
export type Star = {
  id: string
  kind: 'meta' | 'livro' | 'habito'
  title: string
  date: ISODate
  to: string
}

/** Sequências que ganham estrela. */
export const STREAKS = [7, 30, 60, 100, 200, 365]

/** Dias em que cada hábito foi feito. */
export type HabitDays = Map<string, Set<ISODate>>

export type FinancialMovement = {
  goal_id: string | null
  kind: 'entrada' | 'saida'
  amount: number
  occurred_on: ISODate
}

export type StarSources = {
  goals: GoalWithCheckins[]
  books: Book[]
  /** Hábitos, inclusive os arquivados. */
  habits: Item[]
  habitDays: HabitDays
  /** Vazio com o Financeiro fechado: as metas dele ficam de fora. */
  finances: { goals: FinancialGoal[]; movements: FinancialMovement[] } | null
}

/** Período de conclusões de hábito necessário para as estrelas de um mês. */
export function habitWindow(month: MonthKey, today: ISODate): { from: ISODate; to: ISODate } {
  const { from, to } = monthBounds(month)
  return { from: addDays(from, -STREAK_LOOKBACK_DAYS), to: to < today ? to : today }
}

/** O dia em que o total chegou ao alvo e não desceu mais; null se não está lá. */
function crossedOn(steps: { date: ISODate; total: number }[], target: number): ISODate | null {
  let date: ISODate | null = null
  for (const step of steps) {
    if (step.total < target) date = null
    else date ??= step.date
  }
  return date
}

const nth = (dates: ISODate[], n: number) => [...dates].sort()[n - 1] ?? null

/** Quando a meta foi alcançada; null se ainda não foi (ou não dá para saber). */
export function goalReachedOn(goal: GoalWithCheckins, s: StarSources): ISODate | null {
  const target = goal.target_value
  const { from, to } = periodBounds(goal)
  const inPeriod = (d: ISODate) => d >= from && d <= to

  switch (goal.source) {
    case 'financeiro': {
      const linked = s.finances?.goals.find((f) => f.id === goal.financial_goal_id)
      if (!s.finances || !linked) return null
      let total = toCents(linked.starting_amount)
      const steps = s.finances.movements
        .filter((m) => m.goal_id === linked.id)
        .sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))
        .map((m) => {
          total += toCents(m.amount) * (m.kind === 'saida' ? 1 : -1)
          return { date: m.occurred_on, total }
        })
      return crossedOn(steps, toCents(linked.target_amount))
    }
    case 'habito': {
      const days = goal.habit_item_id ? s.habitDays.get(goal.habit_item_id) : undefined
      return target && days ? nth([...days].filter(inPeriod), target) : null
    }
    case 'leitura':
      return target
        ? nth(
            s.books.flatMap((b) => (b.finished_on && inPeriod(b.finished_on) ? b.finished_on : [])),
            target,
          )
        : null
    case 'manual': {
      if (!target) return goal.achieved_on
      const steps = goal.goal_checkins
        .filter((c) => c.value !== null)
        .sort(
          (a, b) =>
            a.checked_on.localeCompare(b.checked_on) || a.created_at.localeCompare(b.created_at),
        )
        .map((c) => ({ date: c.checked_on, total: c.value ?? 0 }))
      return crossedOn(steps, target)
    }
  }
}

/** Os dias em que a sequência do hábito chegou a uma das marcas, dentro do período. */
export function streakMilestones(
  habit: Pick<Item, 'date' | 'rrule'>,
  days: Set<ISODate>,
  window: { from: ISODate; to: ISODate },
): { date: ISODate; length: number }[] {
  const found: { date: ISODate; length: number }[] = []
  let length = 0
  for (const date of occurrencesBetween(habit, window.from, window.to)) {
    length = days.has(date) ? length + 1 : 0
    if (STREAKS.includes(length)) found.push({ date, length })
  }
  return found
}

/** As estrelas do mês, da mais nova para a mais antiga. */
export function monthStars(month: MonthKey, today: ISODate, s: StarSources): Star[] {
  const window = habitWindow(month, today)
  const inMonth = (d: ISODate | null): d is ISODate =>
    d !== null && d.startsWith(`${month}-`) && d <= today
  const stars: Star[] = []

  for (const g of s.goals) {
    const date = goalReachedOn(g, s)
    if (inMonth(date))
      stars.push({ id: `meta-${g.id}`, kind: 'meta', title: g.title, date, to: `/metas/${g.id}` })
  }
  for (const b of s.books) {
    if (b.status === 'lido' && inMonth(b.finished_on))
      stars.push({
        id: `livro-${b.id}`,
        kind: 'livro',
        title: b.title,
        date: b.finished_on,
        to: `/biblioteca/${b.id}`,
      })
  }
  for (const h of s.habits) {
    const days = s.habitDays.get(h.id)
    if (!days) continue
    const unit = isDaily(h) ? 'dias seguidos' : 'vezes seguidas'
    for (const { date, length } of streakMilestones(h, days, window)) {
      if (inMonth(date))
        stars.push({
          id: `habito-${h.id}-${date}`,
          kind: 'habito',
          title: `${h.title}: ${length} ${unit}`,
          date,
          to: '/habitos',
        })
    }
  }
  return stars.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title))
}

const KINDS = [
  { kind: 'meta', one: 'meta alcançada', many: 'metas alcançadas' },
  { kind: 'livro', one: 'livro lido', many: 'livros lidos' },
  { kind: 'habito', one: 'sequência de hábito', many: 'sequências de hábito' },
] as const

/** ["2 metas alcançadas", "1 livro lido"]; só o que aconteceu. */
export function starCounts(stars: Star[]): string[] {
  return KINDS.flatMap(({ kind, one, many }) => {
    const n = stars.filter((s) => s.kind === kind).length
    return n ? `${n} ${n === 1 ? one : many}` : []
  })
}
