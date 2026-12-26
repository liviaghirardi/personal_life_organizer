import type { Item } from '../../lib/db'
import { buildWeekReview, movedDate, plannedDays, targetWeek } from './review'

const MONDAY = '2026-12-21'
const item = (id: string, date: string, overrides: Partial<Item> = {}): Item => ({
  id,
  user_id: 'u',
  kind: 'tarefa',
  area: 'geral',
  title: id,
  notes: null,
  date,
  start_time: null,
  end_time: null,
  rrule: null,
  reminder_minutes: null,
  extra_reminder_minutes: null,
  is_priority: false,
  archived_at: null,
  created_at: '',
  updated_at: '',
  ...overrides,
})

const items = [
  item('feita', '2026-12-21', { area: 'estudos' }),
  item('pendente', '2026-12-22', { area: 'estudos' }),
  item('evento', '2026-12-22', { kind: 'evento' }),
  item('diario', '2026-12-26', { rrule: 'FREQ=DAILY', area: 'saude' }),
  item('sabado', '2026-12-26'),
  item('arquivada', '2026-12-22', { archived_at: '2026-12-22T00:00:00Z' }),
  item('outra-semana', '2026-12-18'),
]
const done = [
  { item_id: 'feita', occurrence_date: '2026-12-21' },
  { item_id: 'diario', occurrence_date: '2026-12-26' },
]

describe('revisão semanal', () => {
  it('calcula os números no domingo', () => {
    const r = buildWeekReview(items, done, MONDAY, '2026-12-27')
    // feita, pendente, evento, sábado e dois dias do diário.
    expect(r).toMatchObject({ done: 2, total: 6, percent: 33, pending: 4, upcoming: 0 })
    expect(r.movable.map((i) => i.id)).toEqual(['pendente', 'sabado'])
    expect(r.areas.find((a) => a.area === 'estudos')).toEqual({
      area: 'estudos',
      done: 1,
      total: 2,
      percent: 50,
    })
  })

  it('no meio da semana, o que está por vir não é pendente', () => {
    const r = buildWeekReview(items, done, MONDAY, '2026-12-23')
    expect(r).toMatchObject({ pending: 2, upcoming: 2 })
    expect(r.movable.map((i) => i.id)).toEqual(['pendente'])
  })

  it('semana vazia não tem porcentagem', () => {
    expect(buildWeekReview([], [], MONDAY, '2026-12-27').percent).toBeNull()
  })

  it('move para o mesmo dia da semana seguinte', () => {
    expect(targetWeek(MONDAY, '2026-12-27')).toBe('2026-12-28')
    expect(movedDate('2026-12-22', MONDAY, '2026-12-27')).toBe('2026-12-29')
  })

  it('revisando uma semana passada, nunca move para um dia que já passou', () => {
    // Quarta, 30/12: terça já foi, então fica para hoje; sexta continua sexta.
    expect(movedDate('2026-12-22', MONDAY, '2026-12-30')).toBe('2026-12-30')
    expect(movedDate('2026-12-25', MONDAY, '2026-12-30')).toBe('2027-01-01')
    // Uma semana bem antiga vem para a atual.
    expect(movedDate('2026-11-06', '2026-11-02', '2026-12-30')).toBe('2027-01-01')
  })

  it('conta o que já está marcado em cada dia', () => {
    expect(plannedDays(items, MONDAY).map((d) => d.count)).toEqual([1, 2, 0, 0, 0, 2, 1])
  })
})
