/** Compromissos lidos do Google → o que cada dia mostra. Só contas, sem rede. */
import { addDays, type ISODate } from '../../lib/dates'
import type { GoogleCalendar, GoogleCalendarEvent } from '../../lib/db'

export type GoogleEntry = {
  event: GoogleCalendarEvent
  calendar: GoogleCalendar | undefined
  date: ISODate
  /** Horários neste dia; null quando ocupa o dia inteiro. */
  start_time: string | null
  end_time: string | null
}

const seconds = (time: string) => {
  const [h, m, s = 0] = time.split(':').map(Number)
  return h * 3600 + m * 60 + s
}

/** Dias que o compromisso ocupa, com o horário em cada um. */
function daysOf(event: GoogleCalendarEvent): Omit<GoogleEntry, 'calendar'>[] {
  const { starts_on, ends_on, start_time, end_time } = event
  if (start_time && end_time) {
    const next = addDays(starts_on, 1)
    if (starts_on === ends_on) return [{ event, date: starts_on, start_time, end_time }]
    // Atravessa a meia-noite, mas dura menos de um dia: fica no dia em que começa.
    if (ends_on === next && seconds(end_time) < seconds(start_time))
      return [{ event, date: starts_on, start_time, end_time: '24:00:00' }]
  }
  // Se termina à meia-noite, o último dia já não conta.
  const last = end_time && seconds(end_time) === 0 ? addDays(ends_on, -1) : ends_on
  const days = []
  for (let date = starts_on; date <= last; date = addDays(date, 1))
    days.push({ event, date, start_time: null, end_time: null })
  return days
}

/** O que cai em [from, to]: dia inteiro primeiro, depois por horário. */
export function googleEntries(
  events: GoogleCalendarEvent[],
  calendars: GoogleCalendar[],
  from: ISODate,
  to: ISODate,
): GoogleEntry[] {
  const byId = new Map(calendars.map((c) => [c.calendar_id, c]))
  return events
    .flatMap(daysOf)
    .filter((e) => e.date >= from && e.date <= to)
    .map((e) => ({ ...e, calendar: byId.get(e.event.calendar_id) }))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.start_time ?? '').localeCompare(b.start_time ?? '') ||
        a.event.title.localeCompare(b.event.title, 'pt-BR'),
    )
}

export const entryKey = ({ event }: GoogleEntry) => `${event.calendar_id} ${event.event_id}`
