/** Uma rodada de envio para uma pessoa. Banco e Google entram por parâmetro. */
import { addDays, type ISODate } from '../../../src/lib/dates.ts'
import { type EventItem, type GoogleEvent, toGoogleEvent } from './event.ts'

export type Connection = {
  user_id: string
  calendar_id: string | null
  time_zone: string
  version: number
  refresh_token: string
  /** item → resumo do que foi enviado. */
  events: Record<string, string>
}
export type Outcome = 'done' | 'more' | 'retry' | 'reconnect'

/** O Google recusou o acesso guardado (retirado pela pessoa ou vencido). */
export class AccessLost extends Error {}

export type Google = {
  calendarExists(id: string): Promise<boolean>
  createCalendar(timeZone: string): Promise<string>
  /** Cria ou substitui. */
  putEvent(calendarId: string, event: GoogleEvent, known: boolean): Promise<void>
  deleteEvent(calendarId: string, itemId: string): Promise<void>
}
export type SyncStore = {
  /** Todos os eventos com data, sem os arquivados. */
  events(userId: string): Promise<EventItem[]>
  setCalendar(userId: string, calendarId: string): Promise<void>
  saveEvent(userId: string, itemId: string, hash: string | null): Promise<void>
}

/** Eventos que já passaram há mais tempo não são enviados na primeira vez. */
const PAST_DAYS = 30
/** O resto continua na próxima rodada, para caber no tempo da função. */
const MAX_CHANGES = 150
const AT_ONCE = 3

export async function hashOf(event: GoogleEvent): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(event))
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function syncConnection(
  connection: Connection,
  store: SyncStore,
  google: Google,
  today: ISODate,
): Promise<Outcome> {
  const { user_id: userId, time_zone: timeZone } = connection
  let calendarId = connection.calendar_id
  let sent = connection.events
  // A pessoa pode ter apagado a agenda no Google: cria outra e envia tudo.
  if (!calendarId || !(await google.calendarExists(calendarId))) {
    calendarId = await google.createCalendar(timeZone)
    await store.setCalendar(userId, calendarId)
    sent = {}
  }

  const changes: (() => Promise<void>)[] = []
  const wanted = new Set<string>()
  const oldest = addDays(today, -PAST_DAYS)
  for (const item of await store.events(userId)) {
    const event = toGoogleEvent(item, timeZone)
    if (!event) continue
    const known = item.id in sent
    if (!known && !item.rrule && item.date! < oldest) continue
    wanted.add(item.id)
    const hash = await hashOf(event)
    if (sent[item.id] === hash) continue
    changes.push(async () => {
      await google.putEvent(calendarId, event, known)
      await store.saveEvent(userId, item.id, hash)
    })
  }
  for (const itemId of Object.keys(sent)) {
    if (wanted.has(itemId)) continue
    changes.push(async () => {
      await google.deleteEvent(calendarId, itemId)
      await store.saveEvent(userId, itemId, null)
    })
  }

  const now = changes.slice(0, MAX_CHANGES)
  for (let i = 0; i < now.length; i += AT_ONCE)
    await Promise.all(now.slice(i, i + AT_ONCE).map((change) => change()))
  return changes.length > MAX_CHANGES ? 'more' : 'done'
}
