/** Pedidos ao Google: acesso (OAuth) e Agenda. */
import { eventId, type GoogleEvent } from './event.ts'
import type { CalendarEntry, EventEntry, GoogleReader } from './read.ts'
import { AccessLost, type Google } from './sync.ts'

/** Cria uma agenda própria e só mexe nela. */
export const SCOPE = 'https://www.googleapis.com/auth/calendar.app.created'
/** Lê as outras agendas, sem poder mudar nada nelas. */
export const READ_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly'
const API = 'https://www.googleapis.com/calendar/v3'
const TOKEN = 'https://oauth2.googleapis.com/token'
const TIMEOUT_MS = 15_000

export type Client = { id: string; secret: string }

export function consentUrl(client: Client, redirectUri: string, state: string): string {
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: client.id,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: `${SCOPE} ${READ_SCOPE}`,
    // Sem isto o Google não devolve o acesso de longa duração.
    access_type: 'offline',
    prompt: 'consent',
    state,
  })}`
}

type TokenReply = {
  access_token?: string
  refresh_token?: string
  scope?: string
  error?: string
}

async function token(client: Client, params: Record<string, string>): Promise<TokenReply> {
  const response = await fetch(TOKEN, {
    method: 'POST',
    body: new URLSearchParams({ client_id: client.id, client_secret: client.secret, ...params }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const reply = (await response.json().catch(() => ({}))) as TokenReply
  if (response.ok) return reply
  if (reply.error === 'invalid_grant') throw new AccessLost()
  throw new Error(`O Google recusou o acesso: ${response.status} ${reply.error ?? ''}`)
}

/**
 * Troca o código da volta pelo acesso; null se a pessoa não marcou a permissão
 * de enviar. Sem a de ler, conecta assim mesmo.
 */
export async function exchangeCode(
  client: Client,
  code: string,
  redirectUri: string,
): Promise<{ refreshToken: string; canRead: boolean } | null> {
  const reply = await token(client, {
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
  })
  const granted = reply.scope?.split(' ') ?? []
  if (!granted.includes(SCOPE) || !reply.refresh_token) return null
  return { refreshToken: reply.refresh_token, canRead: granted.includes(READ_SCOPE) }
}

export async function revoke(refreshToken: string): Promise<void> {
  await fetch('https://oauth2.googleapis.com/revoke', {
    method: 'POST',
    body: new URLSearchParams({ token: refreshToken }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
}

/** A Agenda de uma pessoa, com um acesso novo. */
export async function openCalendar(
  client: Client,
  refreshToken: string,
): Promise<Google & GoogleReader & { deleteCalendar(id: string): Promise<void> }> {
  const { access_token } = await token(client, {
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  })

  /** Devolve a resposta quando deu certo ou quando o código está em `accept`. */
  async function api(method: string, path: string, body?: unknown, accept: number[] = []) {
    const response = await fetch(`${API}${path}`, {
      method,
      headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok && !accept.includes(response.status)) {
      const { error } = await response.json().catch(() => ({ error: null }))
      throw new Error(`Google Agenda: ${method} ${response.status} ${error?.message ?? ''}`)
    }
    if (!response.ok) await response.body?.cancel()
    return response
  }
  /** Todas as páginas de uma lista. */
  async function list<T>(path: string, params: Record<string, string>): Promise<T[]> {
    const items: T[] = []
    let pageToken = ''
    do {
      const query = new URLSearchParams({ ...params, ...(pageToken && { pageToken }) })
      const response = await api('GET', `${path}?${query}`)
      const page = (await response.json()) as { items?: T[]; nextPageToken?: string }
      items.push(...(page.items ?? []))
      pageToken = page.nextPageToken ?? ''
    } while (pageToken)
    return items
  }
  const events = (calendarId: string) => `/calendars/${encodeURIComponent(calendarId)}/events`

  return {
    calendars: () =>
      list<CalendarEntry>('/users/me/calendarList', {
        maxResults: '250',
        fields: 'nextPageToken,items(id,summary,summaryOverride,backgroundColor)',
      }),
    events: (calendarId, from, to) =>
      list<EventEntry>(events(calendarId), {
        singleEvents: 'true',
        timeMin: from,
        timeMax: to,
        maxResults: '2500',
        fields:
          'nextPageToken,items(id,status,summary,htmlLink,eventType,start,end,attendees(self,responseStatus))',
      }),
    async calendarExists(id) {
      const response = await api(
        'GET',
        `/calendars/${encodeURIComponent(id)}`,
        undefined,
        [404, 410],
      )
      if (response.ok) await response.body?.cancel()
      return response.ok
    },
    async createCalendar(timeZone) {
      const response = await api('POST', '/calendars', {
        summary: 'LUNÉ',
        description: 'Eventos do LUNÉ. Para mudar algo, use o app.',
        timeZone,
      })
      return ((await response.json()) as { id: string }).id
    },
    async deleteCalendar(id) {
      await api('DELETE', `/calendars/${encodeURIComponent(id)}`, undefined, [404, 410])
    },
    async putEvent(calendarId, event: GoogleEvent, known) {
      const replace = (accept: number[]) =>
        api('PUT', `${events(calendarId)}/${event.id}`, event, accept)
      const create = (accept: number[]) => api('POST', events(calendarId), event, accept)
      // Já existe (409) ou sumiu de lá (404): usa o outro caminho.
      const response = known ? await replace([404]) : await create([409])
      if (response.ok) await response.body?.cancel()
      else await (await (known ? create([]) : replace([]))).body?.cancel()
    },
    async deleteEvent(calendarId, itemId) {
      await api('DELETE', `${events(calendarId)}/${eventId(itemId)}`, undefined, [404, 410])
    },
  }
}
