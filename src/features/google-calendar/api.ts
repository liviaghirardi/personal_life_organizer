import { FunctionsHttpError } from '@supabase/supabase-js'
import type { ISODate } from '../../lib/dates'
import type { GoogleCalendar, GoogleCalendarEvent } from '../../lib/db'
import { supabase } from '../../lib/supabase'

export type GoogleStatus = {
  connected: boolean
  needs_reconnect: boolean
  /** Há algo que ainda não chegou ao Google. */
  pending: boolean
  synced_at: string | null
  /** A pessoa aceitou que o LUNÉ leia as agendas dela. */
  can_read: boolean
  read_at: string | null
}

export async function fetchStatus(): Promise<GoogleStatus> {
  const { data, error } = await supabase.rpc('google_calendar_status')
  if (error) throw error
  return data as GoogleStatus
}

export async function fetchCalendars(): Promise<GoogleCalendar[]> {
  const { data, error } = await supabase.from('google_calendars').select('*').order('name')
  if (error) throw error
  return data
}

/** Compromissos que tocam o período, das agendas visíveis. */
export async function fetchEvents(from: ISODate, to: ISODate): Promise<GoogleCalendarEvent[]> {
  const { data, error } = await supabase
    .from('google_calendar_events')
    .select('*')
    .lte('starts_on', to)
    .gte('ends_on', from)
  if (error) throw error
  return data
}

export async function showCalendar(id: string, visible: boolean): Promise<void> {
  const { error } = await supabase.rpc('google_show_calendar', {
    p_calendar_id: id,
    p_visible: visible,
  })
  if (error) throw error
}

/** Recusa com motivo conhecido: 'configuracao', 'endereco', 'expirado' ou 'permissao'. */
export class GoogleError extends Error {
  reason: string
  constructor(reason: string) {
    super(reason)
    this.reason = reason
  }
}

async function call<T>(body: Record<string, string>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('google-calendar', { body })
  if (error instanceof FunctionsHttpError) {
    const reply = (await error.context.json().catch(() => null)) as { error?: string } | null
    throw new GoogleError(reply?.error ?? 'falha')
  }
  if (error) throw error
  return data as T
}

/** Endereço da tela de permissão do Google. */
export async function startConnection(): Promise<string> {
  const { url } = await call<{ url: string }>({ action: 'start', origin: window.location.origin })
  return url
}

export async function finishConnection(code: string, state: string): Promise<void> {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions()
  await call({ action: 'finish', code, state, timeZone })
}

/** calendarDeleted é false quando o Google já não deixava mexer na agenda. */
export function disconnect(): Promise<{ calendarDeleted: boolean }> {
  return call({ action: 'disconnect' })
}

export function goTo(url: string) {
  window.location.assign(url)
}
