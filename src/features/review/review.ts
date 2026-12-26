/**
 * Revisão semanal: números da semana, pendentes que podem mudar de dia e a
 * semana seguinte. A semana vai de segunda a domingo.
 */
import { addDays, type ISODate, startOfWeek, weekdayIndex } from '../../lib/dates'
import type { Item, ItemArea, ItemCompletion } from '../../lib/db'
import { expandOccurrences } from '../items/recurrence'

export type AreaSummary = { area: ItemArea; done: number; total: number; percent: number }

export type WeekReview = {
  done: number
  total: number
  percent: number | null
  /** Não feitos até hoje. */
  pending: number
  /** Não feitos que ainda estão por vir nesta semana. */
  upcoming: number
  /** Pendentes que dá para mover: tarefas e lembretes sem repetição. */
  movable: Item[]
  areas: AreaSummary[]
}

const percent = (done: number, total: number) => Math.round((done / total) * 100)

export function buildWeekReview(
  items: Item[],
  completions: Pick<ItemCompletion, 'item_id' | 'occurrence_date'>[],
  monday: ISODate,
  today: ISODate,
): WeekReview {
  const active = items.filter((i) => !i.archived_at)
  const all = expandOccurrences(active, completions, monday, addDays(monday, 6))
  const done = all.filter((o) => o.done).length
  const pending = all.filter((o) => !o.done && o.date <= today)

  const byArea = new Map<ItemArea, { done: number; total: number }>()
  for (const o of all) {
    const sum = byArea.get(o.item.area) ?? { done: 0, total: 0 }
    sum.total++
    if (o.done) sum.done++
    byArea.set(o.item.area, sum)
  }

  return {
    done,
    total: all.length,
    percent: all.length ? percent(done, all.length) : null,
    pending: pending.length,
    upcoming: all.length - done - pending.length,
    movable: pending
      .map((o) => o.item)
      .filter((i) => !i.rrule && (i.kind === 'tarefa' || i.kind === 'lembrete')),
    areas: [...byArea]
      .map(([area, s]) => ({ area, ...s, percent: percent(s.done, s.total) }))
      .sort((a, b) => b.total - a.total),
  }
}

/** Segunda da semana para onde vão os pendentes: a seguinte à revisada, nunca uma que já passou. */
export function targetWeek(monday: ISODate, today: ISODate): ISODate {
  const next = addDays(monday, 7)
  const current = startOfWeek(today)
  return next > current ? next : current
}

/** Novo dia do pendente: o mesmo dia da semana, ou hoje se esse dia já passou. */
export function movedDate(date: ISODate, monday: ISODate, today: ISODate): ISODate {
  const target = addDays(targetWeek(monday, today), weekdayIndex(date))
  return target > today ? target : today
}

/** Quantos itens já estão marcados em cada dia da semana. */
export function plannedDays(items: Item[], monday: ISODate): { date: ISODate; count: number }[] {
  const active = items.filter((i) => !i.archived_at)
  const all = expandOccurrences(active, [], monday, addDays(monday, 6))
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i)
    return { date, count: all.filter((o) => o.date === date).length }
  })
}
