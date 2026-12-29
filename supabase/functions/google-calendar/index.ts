// Edge Function (Deno) do Google Agenda. Atende o app (conectar e desligar, com
// o login da pessoa) e o pg_cron (enviar o que mudou, com o segredo do banco).
import { createClient } from '@supabase/supabase-js'
import type { EventItem } from './event.ts'
import { type Client, consentUrl, exchangeCode, openCalendar, revoke } from './google.ts'
import {
  AccessLost,
  type Connection,
  type Outcome,
  syncConnection,
  type SyncStore,
} from './sync.ts'

const env = (name: string) => {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`Falta configurar ${name}.`)
  return value
}

const db = createClient(env('SUPABASE_URL'), JSON.parse(env('SUPABASE_SECRET_KEYS')).default, {
  auth: { persistSession: false, autoRefreshToken: false },
})

/** Endereços de volta, iguais aos cadastrados no Google Cloud. */
const RETURN_PATH = '/configuracoes/google-agenda'
const ORIGINS = ['https://lune-jade-sigma.vercel.app', 'http://localhost:5173']

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS })

/** Tokens de conectores têm client_id. A assinatura já foi conferida pelo getUser. */
function isConnectorToken(jwt: string): boolean {
  const payload = jwt.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')
  return Boolean(JSON.parse(atob(payload)).client_id)
}

function googleClient(): Client | null {
  const id = Deno.env.get('GOOGLE_CLIENT_ID')
  const secret = Deno.env.get('GOOGLE_CLIENT_SECRET')
  return id && secret ? { id, secret } : null
}

async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(name, args)
  if (error) throw error
  return data as T
}

const PAGE = 1000
const store: SyncStore = {
  async events(userId) {
    const rows: EventItem[] = []
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await db
        .from('items')
        .select('id, title, date, start_time, end_time, rrule')
        .eq('user_id', userId)
        .eq('kind', 'evento')
        .is('archived_at', null)
        .not('date', 'is', null)
        .order('id')
        .range(from, from + PAGE - 1)
      if (error) throw error
      rows.push(...data)
      if (data.length < PAGE) return rows
    }
  },
  setCalendar: (userId, calendarId) =>
    call('google_set_calendar', { p_user_id: userId, p_calendar_id: calendarId }),
  saveEvent: (userId, itemId, hash) =>
    call('google_save_event', { p_user_id: userId, p_item_id: itemId, p_hash: hash }),
}

async function syncAll(client: Client) {
  const connections = await call<Connection[]>('google_claim')
  const today = new Date().toISOString().slice(0, 10)
  const outcomes = await Promise.all(
    connections.map(async (connection): Promise<Outcome> => {
      let outcome: Outcome = 'retry'
      try {
        const google = await openCalendar(client, connection.refresh_token)
        outcome = await syncConnection(connection, store, google, today)
      } catch (error) {
        if (error instanceof AccessLost) outcome = 'reconnect'
        else console.error('Falha ao enviar para o Google Agenda:', error)
      }
      await call('google_finish', {
        p_user_id: connection.user_id,
        p_version: connection.version,
        p_outcome: outcome,
      })
      return outcome
    }),
  )
  return { outcomes }
}

type Body = {
  action?: string
  origin?: string
  code?: string
  state?: string
  timeZone?: string
}

async function connectStart(client: Client, userId: string, { origin }: Body) {
  if (!origin || !ORIGINS.includes(origin)) return reply({ error: 'endereco' }, 400)
  const state = crypto.randomUUID() + crypto.randomUUID()
  const redirectUri = origin + RETURN_PATH
  await call('google_start', { p_user_id: userId, p_state: state, p_redirect_uri: redirectUri })
  return reply({ url: consentUrl(client, redirectUri, state) })
}

async function connectFinish(client: Client, userId: string, { code, state, timeZone }: Body) {
  if (!code || !state || !timeZone) return reply({ error: 'pedido' }, 400)
  // O pedido precisa ter sido começado por esta mesma conta.
  const redirectUri = await call<string | null>('google_take_state', {
    p_user_id: userId,
    p_state: state,
  })
  if (!redirectUri) return reply({ error: 'expirado' }, 400)
  let refreshToken: string | null
  try {
    refreshToken = await exchangeCode(client, code, redirectUri)
  } catch (error) {
    if (error instanceof AccessLost) return reply({ error: 'expirado' }, 400)
    throw error
  }
  if (!refreshToken) return reply({ error: 'permissao' }, 400)
  await call('google_connect', {
    p_user_id: userId,
    p_refresh_token: refreshToken,
    p_time_zone: timeZone,
  })
  return reply({ ok: true })
}

/** Apaga a agenda LUNÉ no Google (são só cópias), devolve o acesso e esquece tudo. */
async function disconnect(client: Client, userId: string) {
  const connection = await call<{ calendar_id: string | null; refresh_token: string } | null>(
    'google_connection',
    { p_user_id: userId },
  )
  if (!connection) return reply({ ok: true, calendarDeleted: true })
  let calendarDeleted = true
  try {
    const google = await openCalendar(client, connection.refresh_token)
    if (connection.calendar_id) await google.deleteCalendar(connection.calendar_id)
    await revoke(connection.refresh_token).catch(() => {})
  } catch (error) {
    // Sem acesso não dá para apagar lá, mas desligar aqui sempre funciona.
    if (!(error instanceof AccessLost)) throw error
    calendarDeleted = !connection.calendar_id
  }
  await call('google_disconnect', { p_user_id: userId })
  return reply({ ok: true, calendarDeleted })
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (request.method !== 'POST') return reply({ error: 'metodo' }, 405)
  try {
    const client = googleClient()
    const secret = request.headers.get('x-push-secret')
    if (secret) {
      if (!(await call<boolean>('push_secret_matches', { p_secret: secret })))
        return reply({ error: 'acesso' }, 401)
      return client ? reply(await syncAll(client)) : reply({ error: 'configuracao' }, 503)
    }

    const jwt = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    const user = jwt ? (await db.auth.getUser(jwt)).data.user : null
    if (!user) return reply({ error: 'acesso' }, 401)
    // Só o app: um conector (o Claude) não liga nem desliga o Google Agenda.
    if (isConnectorToken(jwt!)) return reply({ error: 'acesso' }, 403)
    if (!client) return reply({ error: 'configuracao' }, 503)
    const body = (await request.json().catch(() => ({}))) as Body
    if (body.action === 'start') return await connectStart(client, user.id, body)
    if (body.action === 'finish') return await connectFinish(client, user.id, body)
    if (body.action === 'disconnect') return await disconnect(client, user.id)
    return reply({ error: 'pedido' }, 400)
  } catch (error) {
    console.error('Falha no Google Agenda:', error)
    return reply({ error: 'falha' }, 500)
  }
})
