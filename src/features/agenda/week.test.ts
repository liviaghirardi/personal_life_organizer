import type { Item } from '../../lib/db'
import type { Occurrence } from '../items/recurrence'
import { buildWeek, layoutTimed, monthGrid, shortTime, weekFromParam, weekTitle } from './week'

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
const occ = (i: Item): Occurrence<Item> => ({ item: i, date: i.date!, done: false })

describe('weekTitle', () => {
  it('semana dentro de um mês', () => {
    expect(weekTitle('2026-12-14', 2026)).toBe('14 a 20 de dezembro')
  })
  it('semana que cruza meses e anos', () => {
    expect(weekTitle('2026-11-30', 2026)).toBe('30 de novembro a 6 de dezembro')
    expect(weekTitle('2026-12-28', 2026)).toBe('28 de dezembro de 2026 a 3 de janeiro de 2027')
  })
  it('mostra o ano quando não é o atual', () => {
    expect(weekTitle('2027-03-08', 2026)).toBe('8 a 14 de março de 2027')
  })
})

describe('weekFromParam', () => {
  it('usa a segunda-feira da data pedida', () => {
    expect(weekFromParam('2026-12-17', '2026-12-20')).toBe('2026-12-14')
  })
  it('volta para a semana de hoje se o endereço for inválido', () => {
    expect(weekFromParam('2026-02-31', '2026-12-20')).toBe('2026-12-14')
    expect(weekFromParam('qualquer', '2026-12-20')).toBe('2026-12-14')
    expect(weekFromParam(null, '2026-12-23')).toBe('2026-12-21')
  })
})

it('shortTime', () => {
  expect(shortTime('19:00:00')).toBe('19h')
  expect(shortTime('07:30')).toBe('7h30')
})

describe('layoutTimed', () => {
  it('coloca lado a lado o que acontece ao mesmo tempo', () => {
    const a = item({ start_time: '08:00', end_time: '10:00' })
    const b = item({ start_time: '09:00', end_time: '09:30' })
    const c = item({ start_time: '09:30', end_time: '11:00' })
    const d = item({ start_time: '12:00' })
    const out = layoutTimed([a, b, c, d].map(occ))
    const by = (i: Item) => out.find((o) => o.item.id === i.id)!
    expect([by(a).lane, by(b).lane, by(c).lane]).toEqual([0, 1, 1])
    expect([by(a).lanes, by(b).lanes, by(c).lanes]).toEqual([2, 2, 2])
    expect(by(d)).toMatchObject({ lane: 0, lanes: 1, start: 720, end: 780 })
  })
})

describe('buildWeek', () => {
  it('separa dia todo e horários, aumenta a grade e lista rotina e itens sem dia', () => {
    const daily = item({
      title: 'Faculdade',
      rrule: 'FREQ=WEEKLY;BYDAY=MO,TU',
      start_time: '19:00',
    })
    const early = item({ title: 'Ônibus', date: '2026-12-15', start_time: '05:30' })
    const allDay = item({ title: 'Mensalidade', date: '2026-12-18' })
    const undated = item({ title: 'Ligar para o banco', date: null })
    const archived = item({ title: 'Velho', archived_at: '2026-12-01T00:00:00Z' })
    const nextWeek = item({ title: 'Depois', date: '2026-12-21' })

    const week = buildWeek([daily, early, allDay, undated, archived, nextWeek], [], '2026-12-14')

    expect(week.days.map((d) => d.timed.map((o) => 'item' in o && o.item.title))).toEqual([
      ['Faculdade'],
      ['Ônibus', 'Faculdade'],
      [],
      [],
      [],
      [],
      [],
    ])
    expect(week.days[4].allDay.map((o) => o.item.title)).toEqual(['Mensalidade'])
    expect(week.hours).toEqual({ first: 5, last: 23 })
    expect(week.routine.map((i) => i.title)).toEqual(['Faculdade'])
    expect(week.undated.map((i) => i.title)).toEqual(['Ligar para o banco'])
  })

  it('marca as ocorrências feitas', () => {
    const daily = item({ rrule: 'FREQ=DAILY' })
    const week = buildWeek(
      [daily],
      [{ item_id: daily.id, occurrence_date: '2026-12-16' }],
      '2026-12-14',
    )
    expect(week.days.map((d) => d.allDay[0].done)).toEqual([
      false,
      false,
      true,
      false,
      false,
      false,
      false,
    ])
  })
})

it('monthGrid começa na segunda e cobre o mês', () => {
  const weeks = monthGrid('2026-12-17')
  expect(weeks).toHaveLength(5)
  expect(weeks[0][0]).toEqual({ date: '2026-11-30', inMonth: false })
  expect(weeks[4][6]).toEqual({ date: '2027-01-03', inMonth: false })
})
