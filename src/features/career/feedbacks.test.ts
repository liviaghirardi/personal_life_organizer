import type { CareerFeedback } from '../../lib/db'
import { authorSuggestions, groupByMonth, monthTitle, shortDate, sortFeedbacks } from './feedbacks'

const fb = (overrides: Partial<CareerFeedback>): CareerFeedback => ({
  id: 'f',
  user_id: 'u',
  author: 'Gestora',
  content: 'Bom trabalho',
  received_on: '2026-12-10',
  created_at: '2026-12-10T12:00:00Z',
  updated_at: '',
  ...overrides,
})

describe('feedbacks', () => {
  it('do mais novo para o mais antigo, desempatando pelo registro', () => {
    const list = sortFeedbacks([
      fb({ id: 'velho', received_on: '2026-10-01' }),
      fb({ id: 'dia-cedo', created_at: '2026-12-10T08:00:00Z' }),
      fb({ id: 'dia-tarde', created_at: '2026-12-10T18:00:00Z' }),
      fb({ id: 'novo', received_on: '2026-12-20' }),
    ])
    expect(list.map((f) => f.id)).toEqual(['novo', 'dia-tarde', 'dia-cedo', 'velho'])
  })

  it('agrupa por mês', () => {
    const groups = groupByMonth([
      fb({ id: 'a', received_on: '2026-11-30' }),
      fb({ id: 'b', received_on: '2026-12-01' }),
      fb({ id: 'c', received_on: '2026-12-15' }),
      fb({ id: 'd', received_on: '2025-12-15' }),
    ])
    expect(groups.map((g) => [g.title, g.feedbacks.map((f) => f.id)])).toEqual([
      ['dezembro de 2026', ['c', 'b']],
      ['novembro de 2026', ['a']],
      ['dezembro de 2025', ['d']],
    ])
  })

  it('sugere autores sem repetir, os mais recentes primeiro', () => {
    expect(
      authorSuggestions([
        fb({ author: 'Gestora', received_on: '2026-01-01' }),
        fb({ author: 'Cliente ', received_on: '2026-06-01' }),
        fb({ author: 'gestora', received_on: '2026-03-01' }),
      ]),
    ).toEqual(['Cliente', 'gestora'])
  })

  it('datas', () => {
    expect(monthTitle('2027-03-05')).toBe('março de 2027')
    expect(shortDate('2027-03-05')).toBe('05/03/2027')
  })
})
