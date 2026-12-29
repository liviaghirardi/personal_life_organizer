/** Uma leitura das agendas de uma pessoa: do Google para o LUNÉ, só consulta. */
import { addDays, type ISODate } from '../../../src/lib/dates.ts'
import { localDateTime } from '../send-notifications/due.ts'

export type ReadConnection = {
  user_id: string
  /** A agenda LUNÉ, que fica de fora: os eventos dela saíram daqui. */
  calendar_id: string | null
  time_zone: string
  refresh_token: string
}

export type CalendarEntry = {
  id: string
  summary?: string
  summaryOverride?: string
  backgroundColor?: string
}
type When = { date?: string; dateTime?: string }
export type EventEntry = {
  id: string
  status?: string
  summary?: string
  htmlLink?: string
  eventType?: string
  start?: When
  end?: When
  attendees?: { self?: boolean; responseStatus?: string }[]
}

export type GoogleReader = {
  calendars(): Promise<CalendarEntry[]>
  events(calendarId: string, from: string, to: string): Promise<EventEntry[]>
}
export type SavedCalendar = { id: string; name: string; color: string | null }
export type SavedEvent = {
  event_id: string
  title: string
  starts_on: ISODate
  start_time: string | null
  ends_on: ISODate
  end_time: string | null
  link: string | null
}
export type ReadStore = {
  /** Devolve os ids das agendas que a pessoa quer ver. */
  saveCalendars(userId: string, calendars: SavedCalendar[]): Promise<string[]>
  replaceEvents(userId: string, calendarId: string, events: SavedEvent[]): Promise<void>
}

const PAST_DAYS = 30
const NEXT_DAYS = 365
const AT_ONCE = 3

/** null para o que não é compromisso: recusado, cancelado ou local de trabalho. */
export function toSavedEvent(event: EventEntry, timeZone: string): SavedEvent | null {
  const { start, end } = event
  if (event.status === 'cancelled' || event.eventType === 'workingLocation') return null
  if (event.attendees?.some((a) => a.self && a.responseStatus === 'declined')) return null
  const base = {
    event_id: event.id,
    title: event.summary?.trim().slice(0, 300) || 'Sem título',
    link: event.htmlLink?.startsWith('https://') ? event.htmlLink : null,
  }
  if (start?.date && end?.date) {
    // No Google, o fim do dia inteiro é o dia seguinte.
    const last = addDays(end.date, -1)
    return {
      ...base,
      starts_on: start.date,
      start_time: null,
      ends_on: last < start.date ? start.date : last,
      end_time: null,
    }
  }
  if (!start?.dateTime || !end?.dateTime) return null
  const from = localDateTime(new Date(start.dateTime), timeZone)
  const to = localDateTime(new Date(end.dateTime), timeZone)
  return {
    ...base,
    starts_on: from.date,
    start_time: from.time,
    ends_on: to.date,
    end_time: to.time,
  }
}

/** 'retry' se alguma agenda falhou; as outras ficam guardadas assim mesmo. */
export async function readCalendars(
  { user_id: userId, calendar_id: own, time_zone: timeZone }: ReadConnection,
  store: ReadStore,
  google: GoogleReader,
  today: ISODate,
): Promise<'done' | 'retry'> {
  const calendars = (await google.calendars())
    .filter((c) => c.id !== own)
    .map((c) => ({
      id: c.id,
      name: (c.summaryOverride ?? c.summary ?? '').trim().slice(0, 200) || 'Sem nome',
      color: /^#[0-9a-f]{6}$/i.test(c.backgroundColor ?? '') ? c.backgroundColor! : null,
    }))
  const visible = await store.saveCalendars(userId, calendars)
  const from = `${addDays(today, -PAST_DAYS)}T00:00:00Z`
  const to = `${addDays(today, NEXT_DAYS)}T00:00:00Z`

  let failed = false
  const readOne = async (id: string) => {
    try {
      const events = (await google.events(id, from, to))
        .map((e) => toSavedEvent(e, timeZone))
        .filter((e) => e !== null)
      await store.replaceEvents(userId, id, events)
    } catch (error) {
      failed = true
      console.error('Falha ao ler uma agenda do Google:', error)
    }
  }
  for (let i = 0; i < visible.length; i += AT_ONCE)
    await Promise.all(visible.slice(i, i + AT_ONCE).map(readOne))
  return failed ? 'retry' : 'done'
}
