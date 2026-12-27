import {
  dueReminders,
  localDate,
  type Message,
  type ReminderItem,
  summaryDue,
  summaryMessage,
  whenLabel,
  zonedTime,
} from './due.ts'
import { type Device, run, type SendResult, type Store, type Target } from './run.ts'

const SP = 'America/Sao_Paulo'
/** Horário de São Paulo (UTC-3) → instante. */
const sp = (text: string) => new Date(`${text}-03:00`)

function item(over: Partial<ReminderItem> = {}): ReminderItem {
  return {
    id: 'i1',
    title: 'Dentista',
    date: '2027-01-20',
    start_time: '14:30:00',
    rrule: null,
    reminder_minutes: 0,
    extra_reminder_minutes: null,
    created_at: '2027-01-01T00:00:00Z',
    ...over,
  }
}

describe('fuso', () => {
  it('converte o horário local, inclusive com horário de verão', () => {
    expect(zonedTime('2027-01-20', '14:30:00', SP).toISOString()).toBe('2027-01-20T17:30:00.000Z')
    expect(zonedTime('2027-07-01', '08:00', 'Europe/Lisbon').toISOString()).toBe(
      '2027-07-01T07:00:00.000Z',
    )
    // Dia em que o relógio adianta em Lisboa (28/03/2027).
    expect(zonedTime('2027-03-28', '08:00', 'Europe/Lisbon').toISOString()).toBe(
      '2027-03-28T07:00:00.000Z',
    )
    expect(localDate(new Date('2027-01-21T01:00:00Z'), SP)).toBe('2027-01-20')
  })
})

describe('lembretes', () => {
  const at = (now: string, over: Partial<ReminderItem> = {}) =>
    dueReminders([item(over)], sp(now), SP)

  it('vencem na hora, e não antes', () => {
    expect(at('2027-01-20T14:29:59')).toHaveLength(0)
    expect(at('2027-01-20T14:30:00')).toHaveLength(1)
    expect(at('2027-01-20T14:44:00')).toHaveLength(1)
    expect(at('2027-01-20T14:45:00')).toHaveLength(0)
  })

  it('com antecedência, inclusive os adicionais', () => {
    const over = { reminder_minutes: 4320, extra_reminder_minutes: [1440] }
    expect(at('2027-01-17T14:30:00', over)).toHaveLength(1)
    const [due] = at('2027-01-19T14:31:00', over)
    expect(whenLabel(due!, SP)).toBe('Amanhã, 14h30')
    expect(at('2027-01-20T14:30:00', over)).toHaveLength(0)
  })

  it('sem horário, contam a partir das 8h', () => {
    const over = { start_time: null, reminder_minutes: 1440 }
    expect(at('2027-01-19T07:59:00', over)).toHaveLength(0)
    const [due] = at('2027-01-19T08:00:00', over)
    expect(whenLabel(due!, SP)).toBe('Amanhã')
  })

  it('atravessam a meia-noite', () => {
    const [due] = at('2027-01-19T23:40:00', { start_time: '00:10:00', reminder_minutes: 30 })
    expect(due!.date).toBe('2027-01-20')
    expect(whenLabel(due!, SP)).toBe('Amanhã, 0h10')
  })

  it('seguem a repetição', () => {
    const over = { rrule: 'FREQ=WEEKLY;BYDAY=WE' }
    expect(at('2027-01-27T14:30:00', over)[0]!.date).toBe('2027-01-27')
    expect(at('2027-01-28T14:30:00', over)).toHaveLength(0)
  })

  it('um item criado depois da hora do lembrete não avisa', () => {
    expect(
      at('2027-01-20T14:40:00', { created_at: sp('2027-01-20T14:38:00').toISOString() }),
    ).toHaveLength(0)
    expect(
      at('2027-01-20T14:31:00', { created_at: sp('2027-01-20T14:30:20').toISOString() }),
    ).toHaveLength(1)
  })
})

describe('resumo do dia', () => {
  it('sai às 6h do lugar da pessoa', () => {
    expect(summaryDue(sp('2027-01-20T05:59:00'), SP)).toBeNull()
    expect(summaryDue(sp('2027-01-20T06:01:00'), SP)).toEqual(sp('2027-01-20T06:00:00'))
    expect(summaryDue(sp('2027-01-20T06:15:00'), SP)).toBeNull()
  })

  it('mostra o que falta fazer, na ordem do dia', () => {
    const items = [
      item({ id: 'a', title: 'Academia', start_time: null }),
      item({ id: 'b' }),
      item({ id: 'c', title: 'Reunião', start_time: '09:00:00' }),
      item({ id: 'd', title: 'Feito' }),
      item({ id: 'e', title: 'Outro dia', date: '2027-01-21' }),
    ]
    expect(summaryMessage(items, new Set(['d']), '2027-01-20')).toMatchObject({
      title: 'Bom dia. Hoje tem 3 coisas',
      body: '9h Reunião\n14h30 Dentista\nAcademia',
      url: '/',
    })
    const many = Array.from({ length: 6 }, (_, i) => item({ id: `${i}` }))
    expect(summaryMessage(many, new Set(), '2027-01-20')!.body).toMatch(/\ne mais 2$/)
  })

  it('num dia livre, não envia nada', () => {
    expect(summaryMessage([], new Set(), '2027-01-20')).toBeNull()
  })
})

describe('rodada de envio', () => {
  const device = (id: string): Device => ({
    id,
    endpoint: `https://x/${id}`,
    p256dh: 'k',
    auth: 'a',
  })
  const target = (over: Partial<Target> = {}): Target => ({
    user_id: 'u1',
    reminders: true,
    summary: false,
    time_zone: SP,
    devices: [device('d1')],
    ...over,
  })

  function setup(targets: Target[], over: Partial<Store> = {}) {
    const log = new Set<string>()
    const key = (u: string, s: string | null, at: Date) => `${u}|${s}|${at.toISOString()}`
    const store: Store = {
      targets: async () => targets,
      reminderItems: async () => [item()],
      dayItems: async () => [item()],
      inboxReminders: async () => [],
      completions: async () => [],
      claim: async (u, s, at) => !log.has(key(u, s, at)) && !!log.add(key(u, s, at)),
      release: async (u, s, at) => void log.delete(key(u, s, at)),
      dropDevice: vi.fn(async () => {}),
      ...over,
    }
    const send = vi.fn(async (_d: Device, _m: Message): Promise<SendResult> => 'ok')
    return { store, send }
  }
  const NOW = sp('2027-01-20T14:30:05')

  it('envia para todos os aparelhos, uma vez só', async () => {
    const { store, send } = setup([target({ devices: [device('d1'), device('d2')] })])
    expect(await run(store, send, NOW)).toEqual({ sent: 1, errors: 0 })
    await run(store, send, sp('2027-01-20T14:31:05'))
    expect(send).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenCalledWith(device('d2'), {
      title: 'Dentista',
      body: 'Agora, 14h30',
      url: '/agenda?semana=2027-01-20',
      tag: 'item-i1-2027-01-20',
    })
  })

  it('não avisa do que já foi feito', async () => {
    const { store, send } = setup([target()], {
      completions: async () => [{ item_id: 'i1', occurrence_date: '2027-01-20' }],
    })
    await run(store, send, NOW)
    expect(send).not.toHaveBeenCalled()
  })

  it('respeita as preferências', async () => {
    const { store, send } = setup([target({ reminders: false, summary: true })])
    await run(store, send, NOW)
    expect(send).not.toHaveBeenCalled()
    await run(store, send, sp('2027-01-20T06:00:05'))
    expect(send.mock.calls[0]![1].title).toBe('Bom dia. Hoje tem 1 coisa')
  })

  it('avisa das capturas com hora marcada', async () => {
    const { store, send } = setup([target()], {
      reminderItems: async () => [],
      inboxReminders: async () => [
        { id: 'c1', content: 'Ligar para a oficina\norçamento', remind_at: NOW.toISOString() },
      ],
    })
    await run(store, send, NOW)
    expect(send.mock.calls[0]![1]).toMatchObject({
      title: 'Ligar para a oficina',
      url: '/caixa-de-entrada',
    })
  })

  it('tira o aparelho cancelado e tenta de novo depois de uma falha', async () => {
    const { store, send } = setup([target({ devices: [device('d1'), device('d2')] })])
    send.mockResolvedValueOnce('gone').mockRejectedValueOnce(new Error('rede'))
    expect(await run(store, send, NOW)).toEqual({ sent: 0, errors: 0 })
    expect(store.dropDevice).toHaveBeenCalledExactlyOnceWith('d1')
    expect((await run(store, send, sp('2027-01-20T14:31:05'))).sent).toBe(1)
  })

  it('o erro de uma pessoa não impede o aviso das outras', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { store, send } = setup([
      target({ user_id: 'ruim', time_zone: 'Marte/Olimpo' }),
      target({ user_id: 'boa' }),
    ])
    expect(await run(store, send, NOW)).toEqual({ sent: 1, errors: 1 })
  })
})
