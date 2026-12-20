import { byDate, bySubject, levelFor, score } from './questions'

const log = (subject_id: string, logged_on: string, correct: number, wrong: number) => ({
  subject_id,
  logged_on,
  correct,
  wrong,
})

it('faixas de desempenho', () => {
  expect(levelFor(100)).toBe('otimo')
  expect(levelFor(80)).toBe('otimo')
  expect(levelFor(79)).toBe('bom')
  expect(levelFor(60)).toBe('bom')
  expect(levelFor(59)).toBe('reforcar')
  expect(levelFor(0)).toBe('reforcar')
})

it('soma acertos e erros e arredonda a porcentagem', () => {
  expect(score([{ correct: 2, wrong: 1 }])).toEqual({ correct: 2, wrong: 1, total: 3, percent: 67 })
  expect(score([])).toEqual({ correct: 0, wrong: 0, total: 0, percent: null })
})

it('desempenho por matéria', () => {
  const logs = [
    log('pt', '2026-12-20', 8, 2),
    log('pt', '2026-12-21', 1, 0),
    log('inf', '2026-12-21', 1, 3),
  ]
  const result = bySubject([{ id: 'pt' }, { id: 'inf' }, { id: 'mat' }], logs)
  expect(result.map((r) => r.score.percent)).toEqual([82, 25, null])
  expect(result[0].score).toMatchObject({ correct: 9, wrong: 2, total: 11 })
})

it('histórico por data, do mais recente', () => {
  const logs = [
    log('pt', '2026-12-20', 8, 2),
    log('inf', '2026-12-21', 1, 3),
    log('pt', '2026-12-21', 3, 0),
  ]
  expect(byDate(logs)).toEqual([
    { date: '2026-12-21', correct: 4, wrong: 3, total: 7, percent: 57 },
    { date: '2026-12-20', correct: 8, wrong: 2, total: 10, percent: 80 },
  ])
})
