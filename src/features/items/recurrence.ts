/**
 * Repetição de itens no formato RRULE (RFC 5545), o mesmo do Google Agenda.
 *
 * Subconjunto suportado: FREQ=DAILY|WEEKLY|MONTHLY|YEARLY, INTERVAL, BYDAY
 * (só com WEEKLY), UNTIL (data) e COUNT. A data de início é items.date.
 * Como no RFC, "todo dia 31" pula os meses sem dia 31, e 29/02 só cai em ano bissexto.
 *
 * Com MONTHLY também vale um dia fixo do mês (Repeat.monthDay), usado pelas
 * contas a pagar: BYMONTHDAY=N até 28; de 29 a 31 vira
 * BYMONTHDAY=28,…,N;BYSETPOS=-1, que no RFC (e no Google Agenda) quer dizer
 * "dia N, ou o último dia nos meses mais curtos".
 */
// Com a extensão: a Edge Function de notificações (Deno) também usa este arquivo.
import {
  addDays,
  type ISODate,
  makeISODate,
  parseISODate,
  startOfWeek,
  weekdayIndex,
} from '../../lib/dates.ts'

export const WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const
export type Weekday = (typeof WEEKDAYS)[number]
export type Frequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'

export type Repeat = {
  freq: Frequency
  /** A cada quantos dias/semanas/meses/anos (1 = todo). */
  interval: number
  /** Dias da semana (só para WEEKLY). Vazio = o dia da semana da data de início. */
  byDay: Weekday[]
  /** Última data possível, inclusive. */
  until?: ISODate
  /** Número máximo de ocorrências. */
  count?: number
  /**
   * Só com MONTHLY: dia fixo do mês (1 a 31). Nos meses sem esse dia, cai no
   * último dia do mês. Sem ele, vale o dia da data de início.
   */
  monthDay?: number
}

const FREQS: Frequency[] = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']
const MAX_STEPS = 100_000

// ------------------------------------------------------------------- texto <-> Repeat

/** Lê uma RRULE. Devolve null se estiver vazia, inválida ou fora do subconjunto. */
export function parseRRule(value: string | null | undefined): Repeat | null {
  if (!value) return null
  const parts = new Map<string, string>()
  for (const piece of value.replace(/^RRULE:/i, '').split(';')) {
    const [key, val] = piece.split('=')
    if (!key || val === undefined) return null
    parts.set(key.toUpperCase(), val.toUpperCase())
  }

  const freq = parts.get('FREQ') as Frequency | undefined
  if (!freq || !FREQS.includes(freq)) return null

  const known = new Set([
    'FREQ',
    'INTERVAL',
    'BYDAY',
    'UNTIL',
    'COUNT',
    'WKST',
    'BYMONTHDAY',
    'BYSETPOS',
  ])
  if ([...parts.keys()].some((k) => !known.has(k))) return null

  const interval = Number(parts.get('INTERVAL') ?? '1')
  if (!Number.isInteger(interval) || interval < 1 || interval > 999) return null

  const byDayRaw = parts.get('BYDAY')
  const byDay = byDayRaw ? (byDayRaw.split(',') as Weekday[]) : []
  if (byDay.some((d) => !WEEKDAYS.includes(d))) return null
  if (byDay.length > 0 && freq !== 'WEEKLY') return null

  const repeat: Repeat = { freq, interval, byDay: sortWeekdays(byDay) }

  if (parts.has('BYMONTHDAY') || parts.has('BYSETPOS')) {
    if (freq !== 'MONTHLY') return null
    const monthDay = parseMonthDay(parts.get('BYMONTHDAY'), parts.get('BYSETPOS'))
    if (monthDay === null) return null
    repeat.monthDay = monthDay
  }

  const until = parts.get('UNTIL')
  if (until) {
    const m = /^(\d{4})(\d{2})(\d{2})/.exec(until)
    const date = m && makeISODate(Number(m[1]), Number(m[2]), Number(m[3]))
    if (!date) return null
    repeat.until = date
  }

  const count = parts.get('COUNT')
  if (count) {
    const n = Number(count)
    if (!Number.isInteger(n) || n < 1) return null
    repeat.count = n
  }

  return repeat
}

/**
 * Aceita só as duas formas que toRRule escreve: BYMONTHDAY=N (1 a 28) ou
 * BYMONTHDAY=28,29,…,N;BYSETPOS=-1 (N de 29 a 31). Devolve N.
 */
function parseMonthDay(days: string | undefined, setPos: string | undefined): number | null {
  if (!days) return null
  const list = days.split(',').map(Number)
  if (list.some((d) => !Number.isInteger(d))) return null
  if (list.length === 1 && setPos === undefined) {
    const [d] = list
    return d >= 1 && d <= 28 ? d : null
  }
  const last = list.at(-1) ?? 0
  const expected = Array.from({ length: last - 27 }, (_, i) => 28 + i)
  const ok = setPos === '-1' && last >= 29 && last <= 31 && list.join(',') === expected.join(',')
  return ok ? last : null
}

function monthDayRule(day: number): string {
  if (day <= 28) return `BYMONTHDAY=${day}`
  const days = Array.from({ length: day - 27 }, (_, i) => 28 + i)
  return `BYMONTHDAY=${days.join(',')};BYSETPOS=-1`
}

export function toRRule(repeat: Repeat): string {
  const parts = [`FREQ=${repeat.freq}`]
  if (repeat.interval > 1) parts.push(`INTERVAL=${repeat.interval}`)
  if (repeat.freq === 'MONTHLY' && repeat.monthDay) parts.push(monthDayRule(repeat.monthDay))
  if (repeat.freq === 'WEEKLY' && repeat.byDay.length > 0) {
    parts.push(`BYDAY=${sortWeekdays(repeat.byDay).join(',')}`)
  }
  if (repeat.until) parts.push(`UNTIL=${repeat.until.replaceAll('-', '')}`)
  if (repeat.count) parts.push(`COUNT=${repeat.count}`)
  return parts.join(';')
}

function sortWeekdays(days: Weekday[]): Weekday[] {
  return [...new Set(days)].sort((a, b) => WEEKDAYS.indexOf(a) - WEEKDAYS.indexOf(b))
}

// ------------------------------------------------------------------- ocorrências

/**
 * Datas em que o item acontece dentro de [from, to].
 * Item sem repetição: só a própria data. Item sem data: nenhuma.
 */
export function occurrencesBetween(
  item: { date: ISODate | null; rrule: string | null },
  from: ISODate,
  to: ISODate,
): ISODate[] {
  if (!item.date || from > to) return []
  const start = item.date
  const repeat = parseRRule(item.rrule)
  if (!repeat) return start >= from && start <= to ? [start] : []

  const last = repeat.until && repeat.until < to ? repeat.until : to
  const result: ISODate[] = []
  let produced = 0

  for (const date of generate(start, repeat)) {
    if (date > last) break
    produced++
    if (date >= from) result.push(date)
    if (repeat.count && produced >= repeat.count) break
  }
  return result
}

/** Gera as datas em ordem, a partir da data de início. */
function* generate(start: ISODate, repeat: Repeat): Generator<ISODate> {
  const { freq, interval } = repeat

  if (freq === 'DAILY') {
    for (let i = 0; i < MAX_STEPS; i++) yield addDays(start, i * interval)
    return
  }

  if (freq === 'WEEKLY') {
    const days = repeat.byDay.length
      ? repeat.byDay.map((d) => WEEKDAYS.indexOf(d))
      : [weekdayIndex(start)]
    const firstMonday = startOfWeek(start)
    for (let week = 0; week < MAX_STEPS; week += interval) {
      const monday = addDays(firstMonday, week * 7)
      for (const day of days) {
        const date = addDays(monday, day)
        if (date >= start) yield date
      }
    }
    return
  }

  const s = parseISODate(start)
  const year0 = s.getUTCFullYear()
  const month0 = s.getUTCMonth() // 0-11
  const day = s.getUTCDate()
  const monthDay = freq === 'MONTHLY' ? repeat.monthDay : undefined

  for (let i = 0; i < MAX_STEPS; i++) {
    const months = freq === 'MONTHLY' ? i * interval : i * interval * 12
    const total = month0 + months
    const year = year0 + Math.floor(total / 12)
    const month = (total % 12) + 1
    if (monthDay) {
      // Dia fixo; nos meses mais curtos, o último dia.
      const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
      const date = makeISODate(year, month, Math.min(monthDay, lastDay))
      if (date && date >= start) yield date
      continue
    }
    const date = makeISODate(year, month, day)
    if (date) yield date
  }
}

// ------------------------------------------------------------------- itens + conclusões

export type Occurrence<T> = { item: T; date: ISODate; done: boolean }

/**
 * Expande os itens nas ocorrências do período e marca as feitas.
 * Concluir uma ocorrência não conclui as outras.
 */
export function expandOccurrences<
  T extends { id: string; date: ISODate | null; rrule: string | null; start_time: string | null },
>(
  items: T[],
  completions: { item_id: string; occurrence_date: ISODate }[],
  from: ISODate,
  to: ISODate,
): Occurrence<T>[] {
  const done = new Set(completions.map((c) => `${c.item_id}|${c.occurrence_date}`))
  const result: Occurrence<T>[] = []
  for (const item of items) {
    for (const date of occurrencesBetween(item, from, to)) {
      result.push({ item, date, done: done.has(`${item.id}|${date}`) })
    }
  }
  return result.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      // Dia inteiro antes dos horários.
      (a.item.start_time ?? '').localeCompare(b.item.start_time ?? ''),
  )
}

// ------------------------------------------------------------------- texto para pessoas

const DAY_NAMES: Record<Weekday, string> = {
  MO: 'segunda',
  TU: 'terça',
  WE: 'quarta',
  TH: 'quinta',
  FR: 'sexta',
  SA: 'sábado',
  SU: 'domingo',
}

const WORKDAYS: Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR']

function joinPt(words: string[]): string {
  return words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} e ${words.at(-1)}`
}

/** Descreve a repetição em português, ex.: "Toda segunda e quarta". */
export function describeRepeat(repeat: Repeat | null, start?: ISODate | null): string {
  if (!repeat) return 'Não se repete'
  const { freq, interval, byDay } = repeat
  let text: string

  if (freq === 'DAILY') {
    text = interval === 1 ? 'Todo dia' : `A cada ${interval} dias`
  } else if (freq === 'WEEKLY') {
    const days = byDay.length ? byDay : start ? [WEEKDAYS[weekdayIndex(start)]] : []
    const sameAsWorkdays = days.length === 5 && WORKDAYS.every((d) => days.includes(d))
    if (interval === 1 && sameAsWorkdays) text = 'De segunda a sexta'
    else if (interval === 1 && days.length === 7) text = 'Todo dia'
    else {
      const names = joinPt(days.map((d) => DAY_NAMES[d]))
      const toda = days.length === 1 && (days[0] === 'SA' || days[0] === 'SU') ? 'Todo' : 'Toda'
      text =
        interval === 1
          ? names
            ? `${toda} ${names}`
            : 'Toda semana'
          : `A cada ${interval} semanas${names ? ` (${names})` : ''}`
    }
  } else if (freq === 'MONTHLY') {
    const n = repeat.monthDay ?? (start ? parseISODate(start).getUTCDate() : null)
    const day = n ? ` no dia ${n}${repeat.monthDay && n >= 29 ? ' (ou no último dia)' : ''}` : ''
    text = interval === 1 ? `Todo mês${day}` : `A cada ${interval} meses${day}`
  } else {
    text = interval === 1 ? 'Todo ano' : `A cada ${interval} anos`
  }

  if (repeat.until) {
    const [y, m, d] = repeat.until.split('-')
    text += `, até ${d}/${m}/${y}`
  } else if (repeat.count) {
    text += `, ${repeat.count} ${repeat.count === 1 ? 'vez' : 'vezes'}`
  }
  return text
}

/** Próxima ocorrência a partir de hoje, inclusive (null se não houver). */
export function nextOccurrence(
  item: { date: ISODate | null; rrule: string | null },
  today: ISODate,
  horizonDays = 800,
): ISODate | null {
  return occurrencesBetween(item, today, addDays(today, horizonDays))[0] ?? null
}
