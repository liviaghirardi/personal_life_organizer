import type { Item } from '../../lib/db'
import { buildOverview, dayMessage, weekRange } from './today'

// 2026-12-23 é uma quarta-feira.
const TODAY = '2026-12-23'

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
    date: TODAY,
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

describe('weekRange', () => {
  it('vai de segunda a domingo', () => {
    expect(weekRange(TODAY)).toEqual({ from: '2026-12-21', to: '2026-12-27' })
    expect(weekRange('2026-12-27')).toEqual({ from: '2026-12-21', to: '2026-12-27' })
  })
})

describe('buildOverview', () => {
  it('cronograma de hoje: dia inteiro primeiro, depois por horário', () => {
    const aula = item({ title: 'Aula', start_time: '19:00:00' })
    const onibus = item({ title: 'Ônibus', start_time: '07:00:00' })
    const agua = item({ title: 'Água', rrule: 'FREQ=DAILY', date: '2026-12-01' })
    const amanha = item({ date: '2026-12-24' })
    const o = buildOverview([aula, onibus, agua, amanha], [], TODAY)
    expect(o.schedule.map((s) => s.item.title)).toEqual(['Água', 'Ônibus', 'Aula'])
    expect(o.appointments).toBe(2)
  })

  it('até 3 prioridades, só de hoje', () => {
    const p = (t: string, time: string) => item({ title: t, is_priority: true, start_time: time })
    const o = buildOverview(
      [
        p('d', '22:00:00'),
        p('a', '08:00:00'),
        p('c', '12:00:00'),
        p('b', '09:00:00'),
        item({ is_priority: true, date: '2026-12-24' }),
      ],
      [],
      TODAY,
    )
    expect(o.priorities.map((x) => x.item.title)).toEqual(['a', 'b', 'c'])
  })

  it('progresso do dia e da semana por ocorrência', () => {
    const habito = item({ kind: 'habito', rrule: 'FREQ=DAILY', date: '2026-12-21' })
    const prova = item({ date: '2026-12-26' })
    const o = buildOverview(
      [habito, prova],
      [
        { item_id: habito.id, occurrence_date: '2026-12-21' },
        { item_id: habito.id, occurrence_date: TODAY },
      ],
      TODAY,
    )
    expect(o.day).toEqual({ done: 1, total: 1 })
    // 7 ocorrências do hábito + a prova = 8; 2 feitas.
    expect(o.week.total).toBe(8)
    expect(o.week.done).toBe(2)
    expect(o.week.percent).toBe(25)
    expect(o.week.days.map((d) => d.total)).toEqual([1, 1, 1, 1, 1, 2, 1])
    expect(o.week.days[0]).toEqual({ date: '2026-12-21', done: 1, total: 1 })
  })

  it('semana vazia não inventa porcentagem', () => {
    expect(buildOverview([], [], TODAY).week.percent).toBeNull()
  })

  it('ignora arquivados e conta tarefas sem dia', () => {
    const o = buildOverview(
      [
        item({ archived_at: '2026-12-22T00:00:00Z' }),
        item({ date: null }),
        item({ date: null }),
        item({ date: null, kind: 'lembrete' }),
      ],
      [],
      TODAY,
    )
    expect(o.schedule).toHaveLength(0)
    expect(o.undated).toBe(2)
  })

  it('resume os itens de hoje por área', () => {
    const o = buildOverview(
      [item({ area: 'estudos' }), item({ area: 'estudos' }), item({ area: 'saude' })],
      [],
      TODAY,
    )
    expect(o.areasToday).toEqual([
      { area: 'estudos', count: 2 },
      { area: 'saude', count: 1 },
    ])
  })
})

describe('dayMessage', () => {
  const occ = (n: number) => Array.from({ length: n }, () => ({}) as never)
  it('fala do dia sem cobrar', () => {
    expect(dayMessage({ priorities: [], appointments: 0, day: { done: 0, total: 0 } })).toBe(
      'Seu dia está livre. Se algo surgir, é só anotar no +.',
    )
    expect(dayMessage({ priorities: occ(1), appointments: 0, day: { done: 2, total: 2 } })).toBe(
      'Tudo feito por hoje. Aproveite o resto do dia.',
    )
    expect(dayMessage({ priorities: occ(3), appointments: 6, day: { done: 1, total: 9 } })).toBe(
      'Vamos organizar seu dia? São 3 prioridades e 6 compromissos, no seu ritmo.',
    )
    expect(dayMessage({ priorities: occ(1), appointments: 0, day: { done: 0, total: 1 } })).toBe(
      'Vamos organizar seu dia? É 1 prioridade, no seu ritmo.',
    )
    expect(dayMessage({ priorities: [], appointments: 0, day: { done: 1, total: 3 } })).toBe(
      'Vamos organizar seu dia? Faltam 2 coisas, no seu ritmo.',
    )
  })
})
