import type { ContestDetail, TopicWithReviews } from './api'
import {
  addSkipDate,
  adjustOptions,
  changesByDay,
  changesText,
  dayText,
  durationText,
  emptyAdjustDraft,
  plannedFor,
  planSummary,
  scheduleCoverage,
  topicsPerDay,
} from './schedule'

const topic = (over: Partial<TopicWithReviews> = {}) =>
  ({
    id: 't',
    title: 'Crase',
    studied_on: null,
    study_item: null,
    topic_reviews: [],
    ...over,
  }) as TopicWithReviews

describe('plano de estudo', () => {
  it('escreve durações', () => {
    expect(durationText(0)).toBe('folga')
    expect(durationText(45)).toBe('45 min')
    expect(durationText(60)).toBe('1 h')
    expect(durationText(90)).toBe('1 h 30')
  })

  it('tópicos por dia seguem a regra do banco (pelo menos 1 se houver estudo)', () => {
    expect(topicsPerDay(0, 60)).toBe(0)
    expect(topicsPerDay(30, 60)).toBe(1)
    expect(topicsPerDay(150, 60)).toBe(2)
  })

  it('resume a semana', () => {
    expect(planSummary([120, 120, 120, 120, 120, 0, 0], 60)).toBe(
      'Seg a Sex · 10 h por semana · 10 tópicos por semana',
    )
    expect(planSummary([60, 0, 60, 0, 90, 0, 0], 60)).toBe(
      'Seg, Qua e Sex · 3 h 30 por semana · 3 tópicos por semana',
    )
    expect(planSummary([0, 0, 0, 0, 0, 0, 240], 240)).toBe(
      'Dom · 4 h por semana · 1 tópico por semana',
    )
    expect(planSummary([60, 60, 60, 60, 60, 60, 60], 60)).toMatch(/^Todos os dias/)
    expect(planSummary([0, 0, 0, 0, 0, 0, 0], 60)).toBe('Nenhum dia de estudo no plano')
  })

  it('dia planejado só para tópico pendente com tarefa não feita', () => {
    const planned = { date: '2027-02-01', item_completions: [] }
    expect(plannedFor(topic({ study_item: planned }))).toBe('2027-02-01')
    expect(plannedFor(topic({ study_item: planned, studied_on: '2027-01-30' }))).toBeNull()
    expect(
      plannedFor(
        topic({
          study_item: { ...planned, item_completions: [{ occurrence_date: '2027-02-01' }] },
        }),
      ),
    ).toBeNull()
    expect(plannedFor(topic())).toBeNull()
  })

  it('conta quantos tópicos que faltam têm dia', () => {
    const contest = {
      contest_subjects: [
        {
          contest_topics: [
            topic({ study_item: { date: '2027-02-01', item_completions: [] } }),
            topic(),
            topic({ studied_on: '2027-01-02' }),
          ],
        },
      ],
    } as unknown as ContestDetail
    expect(scheduleCoverage(contest)).toEqual({ pending: 2, planned: 1 })
  })
})

describe('reajuste', () => {
  const today = '2026-12-23'

  it('empurrar pede de 1 a 365 dias', () => {
    const d = emptyAdjustDraft(today)
    expect(adjustOptions({ ...d, days: '3' }, null)).toEqual({ options: { from: today, days: 3 } })
    expect(adjustOptions({ ...d, days: '0' }, null)).toEqual({ error: 'Escolha de 1 a 365 dias.' })
    expect(adjustOptions({ ...d, days: '1.5' }, null)).toEqual({
      error: 'Escolha de 1 a 365 dias.',
    })
  })

  it('redistribuir precisa da prova e de um dia antes dela', () => {
    const d = { ...emptyAdjustDraft(today), mode: 'redistribuir' as const }
    expect(adjustOptions(d, null)).toEqual({
      error: 'Adicione a data da prova no concurso para redistribuir.',
    })
    expect(adjustOptions(d, '2026-12-23')).toEqual({ error: 'Escolha um dia antes da prova.' })
    expect(adjustOptions(d, '2027-03-22')).toEqual({ options: { from: today } })
  })

  it('pular manda os dias em ordem', () => {
    const d = { ...emptyAdjustDraft(today), mode: 'pular' as const }
    expect(adjustOptions(d, null)).toEqual({ error: 'Adicione pelo menos um dia.' })
    const dates = addSkipDate(addSkipDate(['2026-12-26'], '2026-12-24'), '2026-12-26')
    expect(dates).toEqual(['2026-12-24', '2026-12-26'])
    expect(adjustOptions({ ...d, dates }, null)).toEqual({ options: { dates } })
  })

  it('textos e agrupamento da prévia', () => {
    expect(changesText(0)).toBe('Nada muda')
    expect(changesText(1)).toBe('1 item vai mudar')
    expect(changesText(4, true)).toBe('4 itens mudaram de dia')
    expect(dayText('2027-02-01')).toBe('seg, 01/02')
    const c = (title: string, to: string) => ({
      item_id: null,
      topic_id: title,
      title,
      kind: 'estudo' as const,
      from: null,
      to,
    })
    expect(
      changesByDay([c('B', '2027-02-02'), c('A', '2027-02-01'), c('C', '2027-02-02')]).map((g) => [
        g.day,
        g.changes.map((x) => x.title),
      ]),
    ).toEqual([
      ['2027-02-01', ['A']],
      ['2027-02-02', ['B', 'C']],
    ])
  })
})
