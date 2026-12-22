import type { Item } from '../../lib/db'
import { buildHabitWeek, habitStreak, streakText } from './stats'

function habit(overrides: Partial<Item> = {}): Item {
  return {
    id: 'h1',
    user_id: 'u',
    kind: 'habito',
    area: 'saude',
    title: 'Beber água',
    notes: null,
    date: '2026-12-01',
    start_time: null,
    end_time: null,
    rrule: 'FREQ=DAILY',
    reminder_minutes: null,
    extra_reminder_minutes: null,
    is_priority: false,
    archived_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}
const done = (...dates: string[]) => dates.map((d) => ({ item_id: 'h1', occurrence_date: d }))

describe('habitStreak', () => {
  it('conta os dias seguidos feitos até hoje', () => {
    expect(habitStreak(habit(), done('2026-12-21', '2026-12-22', '2026-12-23'), '2026-12-23')).toBe(
      3,
    )
  })

  it('hoje ainda não feito não quebra a sequência', () => {
    expect(habitStreak(habit(), done('2026-12-21', '2026-12-22'), '2026-12-23')).toBe(2)
  })

  it('um dia esquecido recomeça a contagem', () => {
    expect(habitStreak(habit(), done('2026-12-19', '2026-12-20', '2026-12-22'), '2026-12-23')).toBe(
      1,
    )
    expect(habitStreak(habit(), done('2026-12-20'), '2026-12-23')).toBe(0)
  })

  it('em hábitos semanais, pula os dias que não estão programados', () => {
    // Segunda, quarta e sexta. Hoje é quarta, 23/12.
    const h = habit({ rrule: 'FREQ=WEEKLY;BYDAY=MO,WE,FR' })
    expect(habitStreak(h, done('2026-12-16', '2026-12-18', '2026-12-21'), '2026-12-23')).toBe(3)
    // Marca num domingo não conta, nem salva a sequência.
    expect(habitStreak(h, done('2026-12-20', '2026-12-21'), '2026-12-23')).toBe(1)
  })

  it('não conta antes do início do hábito', () => {
    const h = habit({ date: '2026-12-22' })
    expect(habitStreak(h, done('2026-12-21', '2026-12-22', '2026-12-23'), '2026-12-23')).toBe(2)
  })
})

it('streakText', () => {
  expect(streakText(1, 'dia')).toBe('1 dia')
  expect(streakText(12, 'dia')).toBe('12 dias')
  expect(streakText(1, 'vez')).toBe('1 vez')
  expect(streakText(3, 'vez')).toBe('3 vezes')
})

describe('buildHabitWeek', () => {
  it('monta a grade e a taxa da semana só até hoje', () => {
    const water = habit()
    const gym = habit({
      id: 'h2',
      title: 'Treino',
      rrule: 'FREQ=WEEKLY;BYDAY=MO,WE,FR',
      start_time: '17:30:00',
    })
    const archived = habit({ id: 'h3', archived_at: '2026-12-10T00:00:00Z' })
    const task = habit({ id: 't', kind: 'tarefa' })
    const week = buildHabitWeek(
      [water, gym, archived, task],
      [...done('2026-12-21', '2026-12-23'), { item_id: 'h2', occurrence_date: '2026-12-21' }],
      '2026-12-21',
      '2026-12-23',
    )

    expect(week.rows.map((r) => r.habit.title)).toEqual(['Treino', 'Beber água'])
    const [gymRow, waterRow] = week.rows
    expect(gymRow.days.map((d) => d.scheduled)).toEqual([
      true,
      false,
      true,
      false,
      true,
      false,
      false,
    ])
    expect(gymRow.days.map((d) => d.future)).toEqual([false, false, false, true, true, true, true])
    expect(gymRow).toMatchObject({ weekDone: 1, weekTotal: 2, streak: 1, streakUnit: 'vez' })
    expect(waterRow).toMatchObject({ weekDone: 2, weekTotal: 3, streak: 1, streakUnit: 'dia' })
    expect(week).toMatchObject({ done: 3, total: 5, percent: 60 })
  })

  it('sem nada programado, a taxa fica vazia', () => {
    expect(buildHabitWeek([], [], '2026-12-21', '2026-12-23').percent).toBeNull()
  })
})
