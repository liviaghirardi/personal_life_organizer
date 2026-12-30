import { addDays, type ISODate, startOfWeek } from '../../lib/dates'
import type { Item, ItemArea, ItemCompletion } from '../../lib/db'
import type { GoogleEntry } from '../google-calendar/events'
import { expandOccurrences, type Occurrence } from '../items/recurrence'

export const MAX_PRIORITIES = 3

export type DayStat = { date: ISODate; done: number; total: number }

export type Overview = {
  /** Até 3 prioridades de hoje, na ordem do cronograma. */
  priorities: Occurrence<Item>[]
  /** Tudo o que acontece hoje: dia inteiro primeiro, depois por horário. */
  schedule: Occurrence<Item>[]
  /** Compromissos de hoje no Google, na mesma ordem. Não contam como feitos ou por fazer. */
  google: GoogleEntry[]
  /** O que hoje tem horário marcado, aqui e no Google. */
  appointments: number
  day: { done: number; total: number }
  week: { days: DayStat[]; done: number; total: number; percent: number | null }
  /** Quantos itens de hoje há em cada área (só áreas com itens). */
  areasToday: { area: ItemArea; count: number }[]
  /** Tarefas ainda sem dia marcado. */
  undated: number
}

/** Segunda e domingo da semana de hoje. */
export function weekRange(today: ISODate): { from: ISODate; to: ISODate } {
  const from = startOfWeek(today)
  return { from, to: addDays(from, 6) }
}

export function buildOverview(
  items: Item[],
  completions: Pick<ItemCompletion, 'item_id' | 'occurrence_date'>[],
  today: ISODate,
  google: GoogleEntry[] = [],
): Overview {
  const { from, to } = weekRange(today)
  const active = items.filter((i) => !i.archived_at)
  const weekOcc = expandOccurrences(active, completions, from, to)
  const schedule = weekOcc.filter((o) => o.date === today)

  const days: DayStat[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(from, i)
    const list = weekOcc.filter((o) => o.date === date)
    return { date, done: list.filter((o) => o.done).length, total: list.length }
  })
  const weekDone = days.reduce((n, d) => n + d.done, 0)
  const weekTotal = days.reduce((n, d) => n + d.total, 0)

  const byArea = new Map<ItemArea, number>()
  for (const o of schedule) byArea.set(o.item.area, (byArea.get(o.item.area) ?? 0) + 1)

  return {
    priorities: schedule.filter((o) => o.item.is_priority).slice(0, MAX_PRIORITIES),
    schedule,
    google,
    appointments:
      schedule.filter((o) => o.item.start_time).length + google.filter((e) => e.start_time).length,
    day: { done: schedule.filter((o) => o.done).length, total: schedule.length },
    week: {
      days,
      done: weekDone,
      total: weekTotal,
      percent: weekTotal ? Math.round((weekDone / weekTotal) * 100) : null,
    },
    areasToday: [...byArea].map(([area, count]) => ({ area, count })),
    undated: active.filter((i) => !i.date && i.kind === 'tarefa').length,
  }
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`
}

/** Frase abaixo da saudação, no tom do LUNÉ: acolhedor, sem cobrança. */
export function dayMessage(o: Pick<Overview, 'priorities' | 'appointments' | 'day'>): string {
  if (o.day.total === 0 && o.appointments === 0)
    return 'Seu dia está livre. Se algo surgir, é só anotar no +.'
  if (o.day.total > 0 && o.day.done === o.day.total)
    return 'Tudo feito por hoje. Aproveite o resto do dia.'

  const parts: string[] = []
  if (o.priorities.length) parts.push(plural(o.priorities.length, 'prioridade', 'prioridades'))
  if (o.appointments) parts.push(plural(o.appointments, 'compromisso', 'compromissos'))
  if (parts.length === 0) {
    const left = o.day.total - o.day.done
    return `Vamos organizar seu dia? ${left === 1 ? 'Falta 1 coisa' : `Faltam ${left} coisas`}, no seu ritmo.`
  }
  const verb = o.priorities.length + o.appointments === 1 ? 'É' : 'São'
  return `Vamos organizar seu dia? ${verb} ${parts.join(' e ')}, no seu ritmo.`
}
