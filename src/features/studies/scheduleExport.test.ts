import type { ContestDetail, TopicWithReviews } from './api'
import { scheduleCsv, scheduleFileName } from './scheduleExport'
import { scheduleRows } from './scheduleRows'

const TODAY = '2026-12-23'
const topic = (title: string, over: Partial<TopicWithReviews> = {}) =>
  ({
    title,
    studied_on: null,
    study_item: null,
    topic_reviews: [],
    ...over,
  }) as unknown as TopicWithReviews
const planned = (date: string) => ({ study_item: { date, item_completions: [] } })
const review = (interval_days: number, date: string, done = false) => ({
  interval_days,
  item_id: `r${interval_days}`,
  items: { date, item_completions: done ? [{ occurrence_date: date }] : [] },
})
const contest = (subjects: Record<string, TopicWithReviews[]>) =>
  ({
    topic_minutes: 90,
    contest_subjects: Object.entries(subjects).map(([name, contest_topics]) => ({
      name,
      contest_topics,
    })),
  }) as unknown as ContestDetail

describe('exportar o cronograma', () => {
  it('põe estudos e revisões em ordem de data, e o que não tem dia no fim', () => {
    const rows = scheduleRows(
      contest({
        Português: [
          topic('Regência'),
          topic('Crase', {
            studied_on: '2026-12-20',
            topic_reviews: [
              review(1, '2026-12-21', true),
              review(7, '2026-12-27'),
              { ...review(30, ''), items: null },
            ],
          }),
        ],
        Direito: [topic('Atos', planned('2026-12-22')), topic('Licitações', planned(TODAY))],
      }),
      TODAY,
    )
    expect(rows.map((r) => [r.date, r.topic, r.kind, r.minutes, r.status])).toEqual([
      ['2026-12-20', 'Crase', 'Estudo', 90, 'Feito'],
      ['2026-12-21', 'Crase', 'Revisão de 1 dia', null, 'Feito'],
      ['2026-12-22', 'Atos', 'Estudo', 90, 'Ficou para trás'],
      ['2026-12-23', 'Licitações', 'Estudo', 90, 'A fazer'],
      ['2026-12-27', 'Crase', 'Revisão de 7 dias', null, 'A fazer'],
      [null, 'Regência', 'Estudo', 90, 'Sem dia marcado'],
    ])
  })

  it('escreve um CSV que a planilha em português entende, sem fórmulas', () => {
    const rows = scheduleRows(
      contest({
        'Informática; básica': [topic('=SOMA(A1)', planned('2026-12-28')), topic('"Nuvem"')],
      }),
      TODAY,
    )
    expect(scheduleCsv(rows)).toBe(
      [
        '\uFEFFData;Dia da semana;Matéria;Tópico;Tipo;Tempo previsto (min);Situação',
        `28/12/2026;Segunda;"Informática; básica";'=SOMA(A1);Estudo;90;A fazer`,
        ';;"Informática; básica";"""Nuvem""";Estudo;90;Sem dia marcado',
        '',
      ].join('\r\n'),
    )
  })

  it('dá ao arquivo o nome do concurso', () => {
    expect(scheduleFileName('Prefeitura de São João / 2027', TODAY)).toBe(
      'cronograma-prefeitura-de-sao-joao-2027-2026-12-23.csv',
    )
    expect(scheduleFileName('***', TODAY)).toBe('cronograma-2026-12-23.csv')
  })
})
