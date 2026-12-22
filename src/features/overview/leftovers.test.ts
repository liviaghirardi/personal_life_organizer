import type { Item } from '../../lib/db'
import { findLeftovers, fromWhen, leftoverCandidates, leftoverRange } from './leftovers'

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
    date: '2026-12-22',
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

const TODAY = '2026-12-23'

describe('leftovers', () => {
  it('pega só tarefas e lembretes de dias anteriores, sem repetição', () => {
    const yesterday = item({ title: 'Ontem' })
    const older = item({ title: 'Antiga', date: '2026-12-10', kind: 'lembrete' })
    const list = [
      yesterday,
      older,
      item({ title: 'Hoje', date: TODAY }),
      item({ title: 'Sem dia', date: null }),
      item({ title: 'Evento', kind: 'evento' }),
      item({ title: 'Hábito', kind: 'habito', rrule: 'FREQ=DAILY' }),
      item({ title: 'Repete', rrule: 'FREQ=WEEKLY' }),
      item({ title: 'Arquivada', archived_at: '2026-12-22T00:00:00Z' }),
    ]
    const candidates = leftoverCandidates(list, TODAY)
    expect(candidates.map((i) => i.title)).toEqual(['Ontem', 'Antiga'])
    expect(leftoverRange(candidates, TODAY)).toEqual({ from: '2026-12-10', to: '2026-12-22' })
  })

  it('tira o que já foi feito no dia', () => {
    const done = item({ title: 'Feita' })
    const pending = item({ title: 'Pendente' })
    const result = findLeftovers(
      [done, pending],
      [{ item_id: done.id, occurrence_date: '2026-12-22' }],
      TODAY,
    )
    expect(result.map((i) => i.title)).toEqual(['Pendente'])
  })

  it('diz de quando era, sem contar atraso', () => {
    expect(fromWhen('2026-12-22', TODAY)).toBe('ontem')
    expect(fromWhen('2026-12-18', TODAY)).toBe('sexta')
    expect(fromWhen('2026-12-10', TODAY)).toBe('10/12')
  })
})
