import type { ISODate } from '../../lib/dates'
import type { Item, ItemCompletion } from '../../lib/db'
import { type MonthKey, monthOf } from '../finance/finance'
import type { GoogleEntry } from '../google-calendar/events'
import { expandOccurrences, type Occurrence } from '../items/recurrence'
import { type MonthCell, monthGrid } from './week'

export type AgendaView = 'semana' | 'mes'

const VIEW_KEY = 'lune.agenda.visao'

/** A visão que a pessoa usou por último neste aparelho. */
export const savedView = (): AgendaView =>
  localStorage.getItem(VIEW_KEY) === 'mes' ? 'mes' : 'semana'
export const saveView = (view: AgendaView) => localStorage.setItem(VIEW_KEY, view)

/** Mês pedido no endereço (?mes=AAAA-MM), ou o de hoje. */
export const monthFromParam = (param: string | null, today: ISODate): MonthKey =>
  param && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(param) ? param : monthOf(today)

/** Da primeira segunda-feira ao último domingo mostrados no mês. */
export function monthRange(month: MonthKey): { from: ISODate; to: ISODate } {
  const weeks = monthGrid(`${month}-01`)
  return { from: weeks[0][0].date, to: weeks.at(-1)![6].date }
}

export type MonthEntry = Occurrence<Item> | GoogleEntry
export type MonthDay = MonthCell & { entries: MonthEntry[] }

export const startOf = (e: MonthEntry) => ('item' in e ? e.item.start_time : e.start_time)
export const titleOf = (e: MonthEntry) => ('item' in e ? e.item.title : e.event.title)

/** As semanas do mês, com o que há em cada dia: o dia todo primeiro, depois por horário. */
export function buildMonth(
  items: Item[],
  completions: Pick<ItemCompletion, 'item_id' | 'occurrence_date'>[],
  month: MonthKey,
  google: GoogleEntry[] = [],
): MonthDay[][] {
  const { from, to } = monthRange(month)
  const byDay = new Map<ISODate, MonthEntry[]>()
  const active = items.filter((i) => !i.archived_at)
  for (const e of [...expandOccurrences(active, completions, from, to), ...google]) {
    const list = byDay.get(e.date)
    if (list) list.push(e)
    else byDay.set(e.date, [e])
  }
  return monthGrid(`${month}-01`).map((week) =>
    week.map((cell) => ({
      ...cell,
      entries: (byDay.get(cell.date) ?? []).sort(
        (a, b) =>
          (startOf(a) ?? '').localeCompare(startOf(b) ?? '') ||
          titleOf(a).localeCompare(titleOf(b), 'pt-BR'),
      ),
    })),
  )
}
