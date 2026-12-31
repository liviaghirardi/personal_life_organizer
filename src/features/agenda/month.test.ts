import type { GoogleEntry } from '../google-calendar/events'
import type { Item } from '../../lib/db'
import { buildMonth, monthFromParam, monthRange, titleOf } from './month'

let seq = 0
function item(overrides: Partial<Item> = {}): Item {
  seq++
  return {
    id: `i${seq}`,
    user_id: 'u',
    kind: 'tarefa',
    area: 'geral',
    title: `Item ${seq}`,
    notes: null,
    date: '2026-12-14',
    start_time: null,
    end_time: null,
    rrule: null,
    reminder_minutes: null,
    extra_reminder_minutes: null,
    is_priority: false,
    archived_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

describe('mês da agenda', () => {
  it('lê o mês do endereço e ignora o que não é mês', () => {
    expect(monthFromParam('2027-02', '2026-12-23')).toBe('2027-02')
    expect(monthFromParam('2027-13', '2026-12-23')).toBe('2026-12')
    expect(monthFromParam('x', '2026-12-23')).toBe('2026-12')
    expect(monthFromParam(null, '2026-12-23')).toBe('2026-12')
  })

  it('vai da primeira segunda ao último domingo mostrados', () => {
    expect(monthRange('2026-12')).toEqual({ from: '2026-11-30', to: '2027-01-03' })
    expect(monthRange('2027-02')).toEqual({ from: '2027-02-01', to: '2027-02-28' })
  })

  it('junta itens, repetições e Google em ordem, sem os arquivados', () => {
    const gym = item({
      title: 'Treino',
      rrule: 'FREQ=DAILY',
      date: '2026-12-10',
      start_time: '18:00:00',
    })
    const google = {
      event: { calendar_id: 'c', event_id: '1', title: 'Almoço' },
      calendar: undefined,
      date: '2026-12-10',
      start_time: '12:00',
      end_time: '13:00',
    } as GoogleEntry
    const weeks = buildMonth(
      [
        gym,
        item({ title: 'Boleto', date: '2026-12-10' }),
        item({ title: 'Antigo', date: '2026-12-10', archived_at: '2026-12-11T00:00:00Z' }),
        item({ title: 'Sem dia', date: null }),
      ],
      [{ item_id: gym.id, occurrence_date: '2026-12-10' }],
      '2026-12',
      [google],
    )
    const days = weeks.flat()
    const day = (date: string) => days.find((d) => d.date === date)!
    expect(weeks).toHaveLength(5)
    expect(day('2026-12-10').entries.map(titleOf)).toEqual(['Boleto', 'Almoço', 'Treino'])
    expect(day('2026-12-10').entries[2]).toMatchObject({ done: true })
    expect(day('2026-12-11').entries).toMatchObject([{ done: false }])
    // Os dias do mês vizinho que aparecem na grade também mostram o que há neles.
    expect(day('2027-01-03')).toMatchObject({ inMonth: false })
    expect(day('2027-01-03').entries).toHaveLength(1)
    expect(day('2026-12-09').entries).toHaveLength(0)
  })
})
