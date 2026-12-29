import { addDays, type ISODate, makeISODate, parseISODate, startOfWeek } from '../../lib/dates'
import type { Item, ItemCompletion } from '../../lib/db'
import type { GoogleEntry } from '../google-calendar/events'
import { expandOccurrences, type Occurrence } from '../items/recurrence'

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

export const DAY_SHORT = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM']
export const DAY_LONG = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo']

/** Horas mostradas na grade, no mínimo (ela cresce se houver algo antes ou depois). */
export const FIRST_HOUR = 7
export const LAST_HOUR = 23
/** Duração assumida quando o item não tem fim. */
const DEFAULT_MINUTES = 60

function parts(date: ISODate) {
  const d = parseISODate(date)
  return { day: d.getUTCDate(), month: d.getUTCMonth(), year: d.getUTCFullYear() }
}

/** "14 a 20 de dezembro", "28 de dezembro a 3 de janeiro de 2027"… */
export function weekTitle(monday: ISODate, currentYear: number): string {
  const a = parts(monday)
  const b = parts(addDays(monday, 6))
  const year = (y: number) => (a.year !== b.year || y !== currentYear ? ` de ${y}` : '')
  if (a.month === b.month) return `${a.day} a ${b.day} de ${MONTHS[b.month]}${year(b.year)}`
  const left = `${a.day} de ${MONTHS[a.month]}${a.year !== b.year ? ` de ${a.year}` : ''}`
  return `${left} a ${b.day} de ${MONTHS[b.month]}${year(b.year)}`
}

/** "segunda, 14 de dezembro" */
export function dayLabel(date: ISODate, index: number): string {
  const { day, month } = parts(date)
  return `${DAY_LONG[index]}, ${day} de ${MONTHS[month]}`
}

export function monthTitle(date: ISODate): string {
  const { month, year } = parts(date)
  return `${MONTHS[month][0].toUpperCase()}${MONTHS[month].slice(1)} ${year}`
}

/** Segunda-feira da semana pedida no endereço (?semana=AAAA-MM-DD), ou a de hoje. */
export function weekFromParam(param: string | null, today: ISODate): ISODate {
  const m = param?.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const date = m ? makeISODate(Number(m[1]), Number(m[2]), Number(m[3])) : null
  return startOfWeek(date ?? today)
}

/** "19:00:00" → minutos desde a meia-noite. */
export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

/** "19:00" → "19h"; "21:45" → "21h45". */
export function shortTime(time: string): string {
  const [h, m] = time.split(':')
  return `${Number(h)}h${m === '00' ? '' : m}`
}

type Timed<T> = T & {
  start: number
  end: number
  /** Coluna dentro do dia quando há itens ao mesmo tempo. */
  lane: number
  lanes: number
}
export type TimedOccurrence = Timed<Occurrence<Item>>
export type TimedGoogle = Timed<GoogleEntry>

export type AgendaDay = {
  date: ISODate
  allDay: Occurrence<Item>[]
  timed: (TimedOccurrence | TimedGoogle)[]
  googleAllDay: GoogleEntry[]
}

export type AgendaWeek = {
  days: AgendaDay[]
  /** Primeira e última hora da grade. */
  hours: { first: number; last: number }
  /** Itens com horário que se repetem nesta semana (a "rotina"). */
  routine: Item[]
  /** Itens ainda sem dia. */
  undated: Item[]
}

/** Divide itens que se sobrepõem em colunas lado a lado. */
export function layoutTimed<T extends Occurrence<Item> | GoogleEntry>(list: T[]): Timed<T>[] {
  const events = list
    .map((o) => {
      const { start_time, end_time } = 'item' in o ? o.item : o
      const start = toMinutes(start_time!)
      const rawEnd = end_time ? toMinutes(end_time) : start + DEFAULT_MINUTES
      const end = Math.min(Math.max(rawEnd, start + 15), 24 * 60)
      return { ...o, start, end, lane: 0, lanes: 1 }
    })
    .sort((a, b) => a.start - b.start || b.end - a.end)

  let group: Timed<T>[] = []
  let groupEnd = -1
  const close = () => {
    const lanes = Math.max(...group.map((e) => e.lane)) + 1
    for (const e of group) e.lanes = lanes
    group = []
  }
  for (const e of events) {
    if (group.length && e.start >= groupEnd) close()
    const laneEnds: number[] = []
    for (const g of group) laneEnds[g.lane] = Math.max(laneEnds[g.lane] ?? 0, g.end)
    let lane = laneEnds.findIndex((end) => end <= e.start)
    if (lane === -1) lane = laneEnds.length
    e.lane = lane
    group.push(e)
    groupEnd = Math.max(groupEnd, e.end)
  }
  if (group.length) close()
  return events
}

export function buildWeek(
  items: Item[],
  completions: Pick<ItemCompletion, 'item_id' | 'occurrence_date'>[],
  monday: ISODate,
  google: GoogleEntry[] = [],
): AgendaWeek {
  const sunday = addDays(monday, 6)
  const active = items.filter((i) => !i.archived_at)
  const occ = expandOccurrences(active, completions, monday, sunday)

  const days = Array.from({ length: 7 }, (_, i): AgendaDay => {
    const date = addDays(monday, i)
    const list = occ.filter((o) => o.date === date)
    const outside = google.filter((e) => e.date === date)
    return {
      date,
      allDay: list.filter((o) => !o.item.start_time),
      timed: layoutTimed([
        ...list.filter((o) => o.item.start_time),
        ...outside.filter((e) => e.start_time),
      ]),
      googleAllDay: outside.filter((e) => !e.start_time),
    }
  })

  const timed = days.flatMap((d) => d.timed)
  const first = Math.min(FIRST_HOUR, ...timed.map((e) => Math.floor(e.start / 60)))
  const last = Math.max(LAST_HOUR, ...timed.map((e) => Math.ceil(e.end / 60)))

  const routineIds = new Set(
    occ.filter((o) => o.item.rrule && o.item.start_time).map((o) => o.item.id),
  )
  const routine = active
    .filter((i) => routineIds.has(i.id))
    .sort((a, b) => a.start_time!.localeCompare(b.start_time!) || a.title.localeCompare(b.title))

  const undated = active
    .filter((i) => !i.date)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))

  return { days, hours: { first, last: Math.min(last, 24) }, routine, undated }
}

export type MonthCell = { date: ISODate; inMonth: boolean }

/** Semanas (segunda a domingo) do mês da data, para o calendário pequeno. */
export function monthGrid(anchor: ISODate): MonthCell[][] {
  const { month, year } = parts(anchor)
  const first = makeISODate(year, month + 1, 1)!
  const weeks: MonthCell[][] = []
  for (let start = startOfWeek(first); ; start = addDays(start, 7)) {
    const week = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, i)
      return { date, inMonth: parts(date).month === month }
    })
    if (!week.some((c) => c.inMonth)) break
    weeks.push(week)
  }
  return weeks
}
