// Edge Function (Deno) chamada a cada minuto pelo pg_cron, com um segredo que só
// o banco conhece. As contas ficam em due.ts e run.ts, testadas no Vitest.
import { createClient } from '@supabase/supabase-js'
import * as webpush from 'web-push'
import { type ReminderItem } from './due.ts'
import { type Device, run, type SendResult, type Store, type Target } from './run.ts'

const env = (name: string) => {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`Falta configurar ${name}.`)
  return value
}

const db = createClient(env('SUPABASE_URL'), JSON.parse(env('SUPABASE_SECRET_KEYS')).default, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const vapidDetails = {
  subject: 'https://lune-jade-sigma.vercel.app',
  publicKey: env('VAPID_PUBLIC_KEY'),
  privateKey: env('VAPID_PRIVATE_KEY'),
}

const PAGE = 1000
const ITEM =
  'id, title, date, start_time, rrule, reminder_minutes, extra_reminder_minutes, created_at'

/** A API devolve até 1000 linhas por vez. */
// deno-lint-ignore no-explicit-any
async function everyRow<T>(page: (from: number, to: number) => PromiseLike<any>): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(name, args)
  if (error) throw error
  return data as T
}

const store: Store = {
  targets: () => call<Target[]>('push_targets'),
  reminderItems: (userId, from, to) =>
    everyRow<ReminderItem>((a, b) =>
      db
        .from('items')
        .select(ITEM)
        .eq('user_id', userId)
        .is('archived_at', null)
        .or('reminder_minutes.not.is.null,extra_reminder_minutes.not.is.null')
        .or(`rrule.not.is.null,and(date.gte.${from},date.lte.${to})`)
        .order('id')
        .range(a, b),
    ),
  dayItems: (userId, day) =>
    everyRow<ReminderItem>((a, b) =>
      db
        .from('items')
        .select(ITEM)
        .eq('user_id', userId)
        .is('archived_at', null)
        .or(`rrule.not.is.null,date.eq.${day}`)
        .order('id')
        .range(a, b),
    ),
  inboxReminders: (userId, after, until) =>
    everyRow((a, b) =>
      db
        .from('inbox')
        .select('id, content, remind_at')
        .eq('user_id', userId)
        .gt('remind_at', after.toISOString())
        .lte('remind_at', until.toISOString())
        .order('id')
        .range(a, b),
    ),
  completions: (userId, from, to) =>
    everyRow((a, b) =>
      db
        .from('item_completions')
        .select('item_id, occurrence_date')
        .eq('user_id', userId)
        .gte('occurrence_date', from)
        .lte('occurrence_date', to)
        .order('id')
        .range(a, b),
    ),
  claim: (userId, sourceId, at) =>
    call('claim_notification', {
      p_user_id: userId,
      p_source_id: sourceId,
      p_scheduled_for: at.toISOString(),
    }),
  release: (userId, sourceId, at) =>
    call('release_notification', {
      p_user_id: userId,
      p_source_id: sourceId,
      p_scheduled_for: at.toISOString(),
    }),
  dropDevice: (id) => call('drop_push_subscription', { p_id: id }),
}

async function send(device: Device, message: unknown): Promise<SendResult> {
  const { endpoint, headers, body } = webpush.generateRequestDetails(
    { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
    JSON.stringify(message),
    // Depois de 4 horas desligado, um lembrete antigo só atrapalha.
    { vapidDetails, TTL: 4 * 3600, urgency: 'high' },
  )
  delete headers['Content-Length']
  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  })
  await response.body?.cancel()
  if (response.ok) return 'ok'
  if (response.status === 404 || response.status === 410) return 'gone'
  console.error('O serviço de push recusou o aviso:', response.status)
  return 'failed'
}

Deno.serve(async (request) => {
  const secret = request.headers.get('x-push-secret')
  if (request.method !== 'POST' || !secret) return new Response(null, { status: 401 })
  try {
    if (!(await call<boolean>('push_secret_matches', { p_secret: secret })))
      return new Response(null, { status: 401 })
    return Response.json(await run(store, send, new Date()))
  } catch (error) {
    console.error('Falha no envio:', error)
    return new Response(null, { status: 500 })
  }
})
