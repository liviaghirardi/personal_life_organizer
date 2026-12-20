import type { ContestDetail } from './api'
import {
  contestProgress,
  countdown,
  nextPosition,
  parseTopicList,
  progress,
  reviewRows,
} from './contest'

describe('countdown', () => {
  const today = '2026-12-23'
  it('conta os dias até a prova', () => {
    expect(countdown('2027-03-22', today)).toEqual({
      kind: 'future',
      days: 89,
      text: 'Faltam 89 dias',
    })
    expect(countdown('2026-12-24', today)).toMatchObject({ text: 'Falta 1 dia' })
  })
  it('dia da prova e prova que já passou', () => {
    expect(countdown(today, today)).toEqual({ kind: 'today', text: 'A prova é hoje. Boa prova!' })
    expect(countdown('2026-12-10', today)).toEqual({
      kind: 'past',
      text: 'A prova foi em 10/12/2026',
    })
  })
  it('sem data', () => {
    expect(countdown(null, today)).toEqual({ kind: 'none' })
  })
})

describe('progresso', () => {
  it('conta os tópicos estudados', () => {
    expect(
      progress([{ studied_on: '2026-12-01' }, { studied_on: null }, { studied_on: null }]),
    ).toEqual({
      done: 1,
      total: 3,
      percent: 33,
    })
    expect(progress([])).toEqual({ done: 0, total: 0, percent: 0 })
  })
  it('soma as matérias do concurso', () => {
    expect(
      contestProgress([
        { contest_topics: [{ studied_on: '2026-12-01' }] },
        { contest_topics: [{ studied_on: null }] },
      ]),
    ).toMatchObject({ done: 1, total: 2, percent: 50 })
  })
})

describe('parseTopicList', () => {
  it('uma linha por tópico, sem marcadores, vazios ou repetidos', () => {
    const text = `1. Ortografia oficial.
      2.1 Acentuação gráfica
a) Crase;
- Pontuação
• Concordância verbal e nominal

crase`
    expect(parseTopicList(text)).toEqual([
      'Ortografia oficial',
      'Acentuação gráfica',
      'Crase',
      'Pontuação',
      'Concordância verbal e nominal',
    ])
  })
  it('aceita tópicos separados por ponto e vírgula', () => {
    expect(parseTopicList('Planilhas; Editores de texto; Correio eletrônico.')).toEqual([
      'Planilhas',
      'Editores de texto',
      'Correio eletrônico',
    ])
  })
  it('não come palavras que começam com letra e espaço', () => {
    expect(parseTopicList('A crase')).toEqual(['A crase'])
  })
})

it('nextPosition', () => {
  expect(nextPosition([])).toBe(0)
  expect(nextPosition([{ position: 0 }, { position: 4 }])).toBe(5)
})

it('reviewRows: só tópicos com revisões, do estudo mais recente ao mais antigo', () => {
  const t = (
    id: string,
    studied_on: string | null,
    reviews: { interval_days: number; date: string; done?: boolean }[],
  ) => ({
    id,
    title: id,
    studied_on,
    topic_reviews: reviews.map((r) => ({
      interval_days: r.interval_days,
      item_id: `${id}-${r.interval_days}`,
      items: { date: r.date, item_completions: r.done ? [{ occurrence_date: r.date }] : [] },
    })),
  })
  const contest = {
    contest_subjects: [
      {
        name: 'Português',
        contest_topics: [
          t('Crase', '2026-12-10', [
            { interval_days: 1, date: '2026-12-11', done: true },
            { interval_days: 30, date: '2027-01-09' },
          ]),
          t('Pontuação', null, []),
        ],
      },
      {
        name: 'Informática',
        contest_topics: [t('Planilhas', '2026-12-20', [{ interval_days: 7, date: '2026-12-27' }])],
      },
    ],
  } as unknown as ContestDetail

  const rows = reviewRows(contest)
  expect(rows.map((r) => [r.topic.title, r.subject])).toEqual([
    ['Planilhas', 'Informática'],
    ['Crase', 'Português'],
  ])
  expect(rows[1].reviews).toEqual([
    { interval: 1, itemId: 'Crase-1', date: '2026-12-11', done: true },
    null,
    { interval: 30, itemId: 'Crase-30', date: '2027-01-09', done: false },
  ])
})
