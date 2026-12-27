/** Item do LUNÉ → evento do Google Agenda. Só contas, sem rede. */
import { nextOccurrence, parseRRule } from '../../../src/features/items/recurrence.ts'
import { addDays, type ISODate } from '../../../src/lib/dates.ts'
import { zonedTime } from '../send-notifications/due.ts'

export type EventItem = {
  id: string
  title: string
  date: ISODate | null
  start_time: string | null
  end_time: string | null
  rrule: string | null
}

type When = { date: ISODate } | { dateTime: string; timeZone: string }
export type GoogleEvent = {
  id: string
  status: 'confirmed'
  summary: string
  start: When
  end: When
  recurrence: string[]
  reminders: { useDefault: false }
}

/** Sem hora de término, o evento dura uma hora, como na agenda do LUNÉ. */
const DEFAULT_MINUTES = 60

/** O id do evento vem do item: reenviar nunca cria outro. */
export const eventId = (itemId: string) => itemId.replaceAll('-', '').toLowerCase()

const toMinutes = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}
const pad = (n: number) => String(n).padStart(2, '0')

/**
 * No Google, UNTIL acompanha o início: data nos eventos de dia inteiro, e um
 * instante em UTC nos que têm horário.
 */
function googleRule(rrule: string, startTime: string | null, timeZone: string): string {
  const until = parseRRule(rrule)?.until
  if (!until || !startTime) return `RRULE:${rrule}`
  const last = zonedTime(until, startTime, timeZone)
    .toISOString()
    .replace(/[-:]|\.\d+/g, '')
  return `RRULE:${rrule.replace(/UNTIL=[^;]+/i, `UNTIL=${last}`)}`
}

/**
 * null quando o item não acontece em dia nenhum. Só vão nome, dia, horário e
 * repetição: as anotações ficam no LUNÉ.
 */
export function toGoogleEvent(item: EventItem, timeZone: string): GoogleEvent | null {
  if (!item.date) return null
  // O Google conta sempre o dia de início, mesmo fora da repetição.
  const repeat = parseRRule(item.rrule)
  const date = repeat ? nextOccurrence(item, item.date) : item.date
  if (!date) return null

  let start: When = { date }
  let end: When = { date: addDays(date, 1) }
  if (item.start_time) {
    const from = toMinutes(item.start_time)
    const to = item.end_time ? toMinutes(item.end_time) : from + DEFAULT_MINUTES
    const at = (minutes: number): When => ({
      dateTime: `${addDays(date, Math.floor(minutes / 1440))}T${pad(Math.floor((minutes % 1440) / 60))}:${pad(minutes % 60)}:00`,
      timeZone,
    })
    start = at(from)
    end = at(to)
  }
  return {
    id: eventId(item.id),
    status: 'confirmed',
    summary: item.title,
    start,
    end,
    recurrence: repeat ? [googleRule(item.rrule!, item.start_time, timeZone)] : [],
    // O LUNÉ já avisa: não repete o lembrete pelo Google.
    reminders: { useDefault: false },
  }
}
