import { type EventItem, eventId, type GoogleEvent, toGoogleEvent } from './event.ts'
import { consentUrl, exchangeCode, openCalendar, SCOPE } from './google.ts'
import { AccessLost, type Connection, type Google, hashOf, syncConnection } from './sync.ts'

const SP = 'America/Sao_Paulo'
const ID = '0b7c1d2e-0000-4000-a000-00000000000a'
const item = (over: Partial<EventItem> = {}): EventItem => ({
  id: ID,
  title: 'Dentista',
  date: '2027-01-20',
  start_time: '14:30:00',
  end_time: null,
  rrule: null,
  ...over,
})
const event = (over: Partial<EventItem> = {}) => toGoogleEvent(item(over), SP)!

describe('item → evento do Google', () => {
  it('com horário: uma hora quando não tem fim', () => {
    expect(event()).toEqual({
      id: '0b7c1d2e00004000a00000000000000a',
      status: 'confirmed',
      summary: 'Dentista',
      start: { dateTime: '2027-01-20T14:30:00', timeZone: SP },
      end: { dateTime: '2027-01-20T15:30:00', timeZone: SP },
      recurrence: [],
      reminders: { useDefault: false },
    })
    expect(event({ end_time: '16:00:00' }).end).toMatchObject({ dateTime: '2027-01-20T16:00:00' })
    expect(event({ start_time: '23:30:00' }).end).toMatchObject({ dateTime: '2027-01-21T00:30:00' })
  })

  it('o dia inteiro termina no dia seguinte', () => {
    const e = event({ start_time: null, date: '2027-01-31' })
    expect([e.start, e.end]).toEqual([{ date: '2027-01-31' }, { date: '2027-02-01' }])
  })

  it('a repetição começa no primeiro dia em que o evento acontece', () => {
    // 20/01/2027 é quarta; toda segunda começa em 25/01.
    const e = event({ rrule: 'FREQ=WEEKLY;BYDAY=MO' })
    expect(e.start).toMatchObject({ dateTime: '2027-01-25T14:30:00' })
    expect(e.recurrence).toEqual(['RRULE:FREQ=WEEKLY;BYDAY=MO'])
  })

  it('UNTIL vira instante em UTC só quando há horário', () => {
    const rrule = 'FREQ=DAILY;UNTIL=20270131'
    expect(event({ rrule }).recurrence).toEqual(['RRULE:FREQ=DAILY;UNTIL=20270131T173000Z'])
    expect(event({ rrule, start_time: null }).recurrence).toEqual([`RRULE:${rrule}`])
  })

  it('sem dia, ou sem nenhuma ocorrência, não há evento', () => {
    expect(toGoogleEvent(item({ date: null }), SP)).toBeNull()
    expect(toGoogleEvent(item({ rrule: 'FREQ=DAILY;UNTIL=20270101' }), SP)).toBeNull()
  })
})

describe('envio', () => {
  function setup(items: EventItem[], over: Partial<Connection> = {}, exists = true) {
    const connection: Connection = {
      user_id: 'u1',
      calendar_id: 'c1',
      time_zone: SP,
      version: 1,
      refresh_token: 't',
      events: {},
      ...over,
    }
    const store = {
      events: async () => items,
      setCalendar: vi.fn(async () => {}),
      saveEvent: vi.fn(async (_user: string, _item: string, _hash: string | null) => {}),
    }
    const google = {
      calendarExists: vi.fn(async () => exists),
      createCalendar: vi.fn(async () => 'nova'),
      putEvent: vi.fn(async (_calendar: string, _event: GoogleEvent, _known: boolean) => {}),
      deleteEvent: vi.fn(async () => {}),
    } satisfies Google
    return { store, google, go: () => syncConnection(connection, store, google, '2027-01-10') }
  }

  it('na primeira vez, cria a agenda e envia os eventos', async () => {
    const { store, google, go } = setup([item()], { calendar_id: null })
    expect(await go()).toBe('done')
    expect(store.setCalendar).toHaveBeenCalledWith('u1', 'nova')
    expect(google.putEvent).toHaveBeenCalledExactlyOnceWith('nova', event(), false)
    expect(store.saveEvent).toHaveBeenCalledWith('u1', ID, await hashOf(event()))
  })

  it('só envia o que mudou', async () => {
    const same = setup([item()], { events: { [ID]: await hashOf(event()) } })
    await same.go()
    expect(same.google.putEvent).not.toHaveBeenCalled()
    const changed = setup([item({ title: 'Outro' })], { events: { [ID]: await hashOf(event()) } })
    await changed.go()
    expect(changed.google.putEvent.mock.calls[0]![2]).toBe(true)
  })

  it('exclui lá o que saiu daqui', async () => {
    const { store, google, go } = setup([], { events: { [ID]: 'h' } })
    await go()
    expect(google.deleteEvent).toHaveBeenCalledWith('c1', ID)
    expect(store.saveEvent).toHaveBeenCalledWith('u1', ID, null)
  })

  it('se a agenda foi apagada no Google, recomeça em outra', async () => {
    const { google, go } = setup([item()], { events: { [ID]: await hashOf(event()) } }, false)
    await go()
    expect(google.putEvent.mock.calls[0]!.slice(0, 1)).toEqual(['nova'])
  })

  it('não envia eventos antigos, mas mantém os que já estavam lá', async () => {
    const old = item({ date: '2026-11-01' })
    const fresh = setup([old])
    await fresh.go()
    expect(fresh.google.putEvent).not.toHaveBeenCalled()
    const kept = setup([old], { events: { [ID]: await hashOf(toGoogleEvent(old, SP)!) } })
    await kept.go()
    expect(kept.google.deleteEvent).not.toHaveBeenCalled()
  })

  it('com muita coisa, continua na próxima rodada', async () => {
    const many = Array.from({ length: 151 }, (_, i) => item({ id: `id-${i}` }))
    const { google, go } = setup(many)
    expect(await go()).toBe('more')
    expect(google.putEvent).toHaveBeenCalledTimes(150)
  })
})

describe('Google', () => {
  const client = { id: 'cid', secret: 'segredo' }
  const answer = (status: number, body: unknown = {}) =>
    new Response(status === 204 ? null : JSON.stringify(body), { status })
  let requests: string[]

  /** Responde ao acesso e, na ordem, a cada pedido da Agenda. */
  function google(...replies: Response[]) {
    requests = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        if (url.includes('/token')) return answer(200, { access_token: 'a' })
        requests.push(`${init.method} ${new URL(url).pathname.replace('/calendar/v3', '')}`)
        return replies.shift()!
      }),
    )
    return openCalendar(client, 't')
  }

  it('pede só o acesso à agenda criada pelo LUNÉ', () => {
    const url = new URL(consentUrl(client, 'https://x/volta', 's1'))
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      scope: SCOPE,
      state: 's1',
      access_type: 'offline',
      prompt: 'consent',
    })
    expect(url.href).not.toContain('segredo')
  })

  it('sem a permissão marcada, não conecta', async () => {
    vi.stubGlobal('fetch', async () => answer(200, { refresh_token: 'r', scope: 'openid' }))
    expect(await exchangeCode(client, 'c', 'u')).toBeNull()
    vi.stubGlobal('fetch', async () =>
      answer(200, { refresh_token: 'r', scope: `openid ${SCOPE}` }),
    )
    expect(await exchangeCode(client, 'c', 'u')).toBe('r')
  })

  it('distingue acesso retirado de falha passageira', async () => {
    vi.stubGlobal('fetch', async () => answer(400, { error: 'invalid_grant' }))
    await expect(openCalendar(client, 't')).rejects.toBeInstanceOf(AccessLost)
    vi.stubGlobal('fetch', async () => answer(503))
    await expect(openCalendar(client, 't')).rejects.not.toBeInstanceOf(AccessLost)
  })

  it('cria, e troca por atualizar se o evento já existir', async () => {
    const calendar = await google(answer(409), answer(200))
    await calendar.putEvent('c1', event(), false)
    expect(requests).toEqual([
      'POST /calendars/c1/events',
      `PUT /calendars/c1/events/${eventId(ID)}`,
    ])
  })

  it('excluir o que já não existe não é erro; um 403 é', async () => {
    const calendar = await google(answer(410), answer(403, { error: { message: 'cota' } }))
    await calendar.deleteEvent('c1', ID)
    await expect(calendar.deleteEvent('c1', ID)).rejects.toThrow('403 cota')
  })
})
