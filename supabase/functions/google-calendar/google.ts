/** Pedidos ao Google: acesso (OAuth) e Agenda. */
import { eventId, type GoogleEvent } from './event.ts'
import { AccessLost, type Google } from './sync.ts'

/** Cria uma agenda própria e só mexe nela; não vê as outras agendas da pessoa. */
export const SCOPE = 'https://www.googleapis.com/auth/calendar.app.created'
const API = 'https://www.googleapis.com/calendar/v3'
const TOKEN = 'https://oauth2.googleapis.com/token'
const TIMEOUT_MS = 15_000

export type Client = { id: string; secret: string }

export function consentUrl(client: Client, redirectUri: string, state: string): string {
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: client.id,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPE,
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

/** Troca o código da volta pelo acesso; null se a pessoa não marcou a permissão. */
export async function exchangeCode(
  client: Client,
  code: string,
  redirectUri: string,
): Promise<string | null> {
  const reply = await token(client, {
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
  })
  const granted = reply.scope?.split(' ').includes(SCOPE)
  return granted && reply.refresh_token ? reply.refresh_token : null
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
): Promise<Google & { deleteCalendar(id: string): Promise<void> }> {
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
  const events = (calendarId: string) => `/calendars/${encodeURIComponent(calendarId)}/events`

  return {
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
