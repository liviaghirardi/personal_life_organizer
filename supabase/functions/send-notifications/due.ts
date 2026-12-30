/** O que avisar agora: contas de data, sem banco nem rede. */
import { occurrencesBetween } from '../../../src/features/items/recurrence.ts'
import { addDays, daysBetween, type ISODate, parseISODate } from '../../../src/lib/dates.ts'

/** Um envio que falhou ou atrasou ainda sai até este tempo depois da hora. */
export const LATE_MS = 15 * 60_000
/** Itens sem horário: o lembrete conta a partir das 8h do dia. */
export const ALL_DAY_TIME = '08:00'
export const SUMMARY_TIME = '06:00'

export type ReminderItem = {
  id: string
  title: string
  date: ISODate | null
  start_time: string | null
  rrule: string | null
  reminder_minutes: number | null
  extra_reminder_minutes: number[] | null
  created_at: string
}

export type Message = { title: string; body: string; url: string; tag: string }
export type DueReminder = { item: ReminderItem; date: ISODate; at: Date }

const parts = (at: Date, timeZone: string) => {
  const p: Record<string, string> = {}
  for (const { type, value } of new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at))
    p[type] = value
  return p
}

/** O dia de um instante, no fuso da pessoa. */
export function localDate(at: Date, timeZone: string): ISODate {
  const p = parts(at, timeZone)
  return `${p.year}-${p.month}-${p.day}`
}

/** O dia e a hora de um instante, no fuso da pessoa. */
export function localDateTime(at: Date, timeZone: string): { date: ISODate; time: string } {
  const p = parts(at, timeZone)
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}:${p.second}` }
}

/** Dia e hora locais → instante. */
export function zonedTime(date: ISODate, time: string, timeZone: string): Date {
  const [h, m] = time.split(':').map(Number)
  const wall = parseISODate(date).getTime() + (h * 60 + m) * 60_000
  const offset = (at: number) => {
    const p = parts(new Date(at), timeZone)
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - at
  }
  // A segunda volta acerta os dias em que o horário de verão muda.
  return new Date(wall - offset(wall - offset(wall)))
}

const isDue = (at: Date, now: Date) =>
  at.getTime() <= now.getTime() && at.getTime() > now.getTime() - LATE_MS

/** Lembretes que vencem agora (ou venceram há pouco), sem olhar as conclusões. */
export function dueReminders(items: ReminderItem[], now: Date, timeZone: string): DueReminder[] {
  const due = new Map<string, DueReminder>()
  for (const item of items) {
    const minutes = [item.reminder_minutes, ...(item.extra_reminder_minutes ?? [])]
    for (const before of minutes) {
      if (before === null) continue
      const shift = before * 60_000
      const from = localDate(new Date(now.getTime() - LATE_MS + shift), timeZone)
      const to = localDate(new Date(now.getTime() + shift), timeZone)
      for (const date of occurrencesBetween(item, from, to)) {
        const start = zonedTime(date, item.start_time ?? ALL_DAY_TIME, timeZone)
        const at = new Date(start.getTime() - shift)
        // Criar agora um item cuja hora do lembrete já passou não avisa.
        if (!isDue(at, now) || at.getTime() < Date.parse(item.created_at) - 60_000) continue
        due.set(`${item.id}|${at.getTime()}`, { item, date, at })
      }
    }
  }
  return [...due.values()]
}

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

/** "14h", "14h30". */
export function shortTime(time: string): string {
  const [h, m] = time.split(':')
  return `${Number(h)}h${m === '00' ? '' : m}`
}

/** "Agora", "Hoje, 14h30", "Amanhã", "Segunda, 14/12, 9h". */
export function whenLabel({ item, date, at }: DueReminder, timeZone: string): string {
  if (item.start_time && zonedTime(date, item.start_time, timeZone).getTime() === at.getTime())
    return `Agora, ${shortTime(item.start_time)}`
  const days = daysBetween(localDate(at, timeZone), date)
  const [, month, day] = date.split('-')
  const label =
    days === 0
      ? 'Hoje'
      : days === 1
        ? 'Amanhã'
        : `${WEEKDAYS[parseISODate(date).getUTCDay()]}, ${day}/${month}`
  return item.start_time ? `${label}, ${shortTime(item.start_time)}` : label
}

export function reminderMessage(due: DueReminder, timeZone: string): Message {
  return {
    title: due.item.title,
    body: whenLabel(due, timeZone),
    url: `/agenda?semana=${due.date}`,
    tag: `item-${due.item.id}-${due.date}`,
  }
}

/** A hora do resumo de hoje, se for agora. */
export function summaryDue(now: Date, timeZone: string): Date | null {
  const at = zonedTime(localDate(now, timeZone), SUMMARY_TIME, timeZone)
  return isDue(at, now) ? at : null
}

const SHOWN = 4

/** Resumo do dia; null quando não há nada marcado (ou tudo já foi feito). */
export function summaryMessage(
  items: Pick<ReminderItem, 'id' | 'title' | 'date' | 'start_time' | 'rrule'>[],
  done: Set<string>,
  today: ISODate,
): Message | null {
  const list = items
    .filter((i) => !done.has(i.id) && occurrencesBetween(i, today, today).length > 0)
    // Com horário primeiro, na ordem do dia; depois o que é do dia inteiro.
    .sort(
      (a, b) =>
        (a.start_time ?? '99').localeCompare(b.start_time ?? '99') ||
        a.title.localeCompare(b.title, 'pt-BR'),
    )
  if (list.length === 0) return null
  const lines = list
    .slice(0, SHOWN)
    .map((i) => (i.start_time ? `${shortTime(i.start_time)} ${i.title}` : i.title))
  const rest = list.length - SHOWN
  if (rest > 0) lines.push(`e mais ${rest}`)
  return {
    title:
      list.length === 1 ? 'Bom dia. Hoje tem 1 coisa' : `Bom dia. Hoje tem ${list.length} coisas`,
    body: lines.join('\n'),
    url: '/',
    tag: `resumo-${today}`,
  }
}

/** Dias que podem ter lembrete agora: até 30 dias antes, com folga para o fuso. */
export function reminderWindow(now: Date): { from: ISODate; to: ISODate } {
  const today = now.toISOString().slice(0, 10)
  return { from: addDays(today, -2), to: addDays(today, 32) }
}
