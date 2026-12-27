import { addDays, type ISODate } from '../../lib/dates'
import type { Item, ItemCompletion } from '../../lib/db'
import { occurrencesBetween, parseRRule } from '../items/recurrence'

/** Quantos dias para trás olhamos ao contar a sequência. */
export const STREAK_LOOKBACK_DAYS = 400

type Done = Pick<ItemCompletion, 'item_id' | 'occurrence_date'>

export type HabitDay = {
  date: ISODate
  /** O hábito está programado para este dia. */
  scheduled: boolean
  done: boolean
  /** Dia que ainda não chegou. */
  future: boolean
}

export type HabitRow = {
  habit: Item
  days: HabitDay[]
  streak: number
  /** "dia" para hábitos diários, "vez" para os outros. */
  streakUnit: 'dia' | 'vez'
  /** Feitos e programados na semana, só até hoje. */
  weekDone: number
  weekTotal: number
}

export type HabitWeek = {
  rows: HabitRow[]
  done: number
  total: number
  /** Taxa da semana até hoje; null se nada estava programado. */
  percent: number | null
}

export function isHabit(item: Item) {
  return item.kind === 'habito' && !item.archived_at
}

function doneSet(completions: Done[]) {
  return new Set(completions.map((c) => `${c.item_id}|${c.occurrence_date}`))
}

/**
 * Sequência: quantas ocorrências programadas seguidas foram feitas, contando de hoje para trás.
 * Hoje ainda não feito não quebra a sequência (o dia não acabou).
 * Marcas em dias fora da programação não contam.
 */
export function habitStreak(
  habit: Pick<Item, 'id' | 'date' | 'rrule'>,
  completions: Done[],
  today: ISODate,
): number {
  const done = doneSet(completions)
  const dates = occurrencesBetween(habit, addDays(today, -STREAK_LOOKBACK_DAYS), today).reverse()
  let streak = 0
  for (const [i, date] of dates.entries()) {
    const isDone = done.has(`${habit.id}|${date}`)
    if (isDone) streak++
    else if (i === 0 && date === today) continue
    else break
  }
  return streak
}

export function isDaily(habit: Pick<Item, 'rrule'>) {
  const repeat = parseRRule(habit.rrule)
  return repeat?.freq === 'DAILY' && repeat.interval === 1
}

export function streakText(n: number, unit: 'dia' | 'vez') {
  if (unit === 'dia') return `${n} ${n === 1 ? 'dia' : 'dias'}`
  return `${n} ${n === 1 ? 'vez' : 'vezes'}`
}

export function buildHabitWeek(
  habits: Item[],
  completions: Done[],
  monday: ISODate,
  today: ISODate,
): HabitWeek {
  const done = doneSet(completions)
  const sunday = addDays(monday, 6)
  const rows = habits
    .filter(isHabit)
    .sort(
      (a, b) =>
        (a.start_time ?? '99').localeCompare(b.start_time ?? '99') ||
        a.title.localeCompare(b.title),
    )
    .map((habit): HabitRow => {
      const scheduled = new Set(occurrencesBetween(habit, monday, sunday))
      const days = Array.from({ length: 7 }, (_, i): HabitDay => {
        const date = addDays(monday, i)
        return {
          date,
          scheduled: scheduled.has(date),
          done: done.has(`${habit.id}|${date}`),
          future: date > today,
        }
      })
      const counted = days.filter((d) => d.scheduled && !d.future)
      return {
        habit,
        days,
        streak: habitStreak(habit, completions, today),
        streakUnit: isDaily(habit) ? 'dia' : 'vez',
        weekDone: counted.filter((d) => d.done).length,
        weekTotal: counted.length,
      }
    })
  const doneCount = rows.reduce((n, r) => n + r.weekDone, 0)
  const total = rows.reduce((n, r) => n + r.weekTotal, 0)
  return {
    rows,
    done: doneCount,
    total,
    percent: total ? Math.round((doneCount / total) * 100) : null,
  }
}
