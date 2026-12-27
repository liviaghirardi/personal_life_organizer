/** Uma rodada de envio. O banco e o push entram por parâmetro, para dar para testar. */
import type { ISODate } from '../../../src/lib/dates.ts'
import {
  dueReminders,
  LATE_MS,
  localDate,
  type Message,
  reminderMessage,
  type ReminderItem,
  reminderWindow,
  summaryDue,
  summaryMessage,
} from './due.ts'

export type Device = { id: string; endpoint: string; p256dh: string; auth: string }
export type Target = {
  user_id: string
  reminders: boolean
  summary: boolean
  time_zone: string
  devices: Device[]
}
export type SendResult = 'ok' | 'gone' | 'failed'

export type Store = {
  targets(): Promise<Target[]>
  /** Itens com lembrete que se repetem ou caem no período. */
  reminderItems(userId: string, from: ISODate, to: ISODate): Promise<ReminderItem[]>
  /** Itens que se repetem ou são do dia. */
  dayItems(userId: string, day: ISODate): Promise<ReminderItem[]>
  /** Capturas da caixa de entrada com hora marcada depois de `after`, até `until`. */
  inboxReminders(
    userId: string,
    after: Date,
    until: Date,
  ): Promise<{ id: string; content: string; remind_at: string }[]>
  completions(
    userId: string,
    from: ISODate,
    to: ISODate,
  ): Promise<{ item_id: string; occurrence_date: ISODate }[]>
  claim(userId: string, sourceId: string | null, at: Date): Promise<boolean>
  release(userId: string, sourceId: string | null, at: Date): Promise<void>
  dropDevice(id: string): Promise<void>
}

type Notice = { sourceId: string | null; at: Date; message: Message }

async function noticesFor(store: Store, target: Target, now: Date): Promise<Notice[]> {
  const { user_id: userId, time_zone: timeZone } = target
  const notices: Notice[] = []

  if (target.reminders) {
    const { from, to } = reminderWindow(now)
    const due = dueReminders(await store.reminderItems(userId, from, to), now, timeZone)
    if (due.length > 0) {
      const days = due.map((d) => d.date).sort()
      const completions = await store.completions(userId, days[0]!, days.at(-1)!)
      const done = new Set(completions.map((c) => `${c.item_id}|${c.occurrence_date}`))
      for (const d of due) {
        if (done.has(`${d.item.id}|${d.date}`)) continue
        notices.push({ sourceId: d.item.id, at: d.at, message: reminderMessage(d, timeZone) })
      }
    }
    const captured = await store.inboxReminders(userId, new Date(now.getTime() - LATE_MS), now)
    for (const c of captured) {
      const text = c.content.split('\n')[0]!.trim()
      notices.push({
        sourceId: c.id,
        at: new Date(c.remind_at),
        message: {
          title: text.length > 120 ? `${text.slice(0, 119)}…` : text,
          body: 'Da sua caixa de entrada',
          url: '/caixa-de-entrada',
          tag: `captura-${c.id}`,
        },
      })
    }
  }

  const summaryAt = target.summary ? summaryDue(now, timeZone) : null
  if (summaryAt) {
    const today = localDate(now, timeZone)
    const [items, completions] = await Promise.all([
      store.dayItems(userId, today),
      store.completions(userId, today, today),
    ])
    const message = summaryMessage(items, new Set(completions.map((c) => c.item_id)), today)
    if (message) notices.push({ sourceId: null, at: summaryAt, message })
  }
  return notices
}

/** Envia o que vence agora. Devolve quantos avisos saíram e quantas pessoas deram erro. */
export async function run(
  store: Store,
  send: (device: Device, message: Message) => Promise<SendResult>,
  now: Date,
): Promise<{ sent: number; errors: number }> {
  let sent = 0
  const results = await Promise.allSettled(
    (await store.targets()).map(async (target) => {
      for (const { sourceId, at, message } of await noticesFor(store, target, now)) {
        // Reserva antes de enviar: duas rodadas ao mesmo tempo não repetem o aviso.
        if (!(await store.claim(target.user_id, sourceId, at))) continue
        const outcomes = await Promise.all(
          target.devices.map(async (device): Promise<SendResult> => {
            const result = await send(device, message).catch(() => 'failed' as const)
            if (result === 'gone') await store.dropDevice(device.id)
            return result
          }),
        )
        if (outcomes.includes('ok')) sent++
        // Falha passageira em todos: a próxima rodada tenta de novo.
        else if (outcomes.includes('failed')) await store.release(target.user_id, sourceId, at)
      }
    }),
  )
  const failures = results.filter((r) => r.status === 'rejected')
  for (const f of failures) console.error('Falha ao preparar os avisos:', f.reason)
  return { sent, errors: failures.length }
}
