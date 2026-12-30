import { csvFile, csvText } from '../../lib/csv'
import type { ISODate } from '../../lib/dates'
import { weekdayIndex } from '../../lib/dates'
import type { ContestDetail } from './api'
import { shortDate } from './contest'
import { PLAN_DAYS, plannedFor } from './schedule'

export type ScheduleRow = {
  /** Dia marcado, ou o dia em que foi estudado. */
  date: ISODate | null
  subject: string
  topic: string
  kind: string
  minutes: number | null
  status: 'Feito' | 'Atrasado' | 'A fazer' | 'Sem dia marcado'
}

/** Estudos e revisões em ordem de data; os tópicos sem dia ficam no fim, na ordem do edital. */
export function scheduleRows(contest: ContestDetail, today: ISODate): ScheduleRow[] {
  const statusOf = (date: ISODate | null, done: boolean): ScheduleRow['status'] =>
    done ? 'Feito' : !date ? 'Sem dia marcado' : date < today ? 'Atrasado' : 'A fazer'
  const rows = contest.contest_subjects.flatMap((s) =>
    s.contest_topics.flatMap((t): ScheduleRow[] => {
      const row = { subject: s.name, topic: t.title }
      const date = t.studied_on ?? plannedFor(t)
      return [
        {
          ...row,
          date,
          kind: 'Estudo',
          minutes: contest.topic_minutes,
          status: statusOf(date, t.studied_on !== null),
        },
        ...t.topic_reviews.flatMap((r): ScheduleRow[] =>
          r.items?.date
            ? [
                {
                  ...row,
                  date: r.items.date,
                  kind: `Revisão de ${r.interval_days} ${r.interval_days === 1 ? 'dia' : 'dias'}`,
                  minutes: null,
                  status: statusOf(r.items.date, r.items.item_completions.length > 0),
                },
              ]
            : [],
        ),
      ]
    }),
  )
  // A ordenação mantém a ordem do edital dentro do mesmo dia.
  return rows.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
}

const HEADER = [
  'Data',
  'Dia da semana',
  'Matéria',
  'Tópico',
  'Tipo',
  'Tempo previsto (min)',
  'Situação',
]

export function scheduleCsv(rows: ScheduleRow[]): string {
  return csvFile([
    HEADER,
    ...rows.map((r) => [
      r.date ? shortDate(r.date) : '',
      r.date ? PLAN_DAYS[weekdayIndex(r.date)].long : '',
      csvText(r.subject),
      csvText(r.topic),
      r.kind,
      r.minutes === null ? '' : String(r.minutes),
      r.status,
    ]),
  ])
}

/** "Prefeitura de Itu" → "cronograma-prefeitura-de-itu-2026-12-29.csv". */
export function scheduleFileName(contestName: string, today: ISODate): string {
  const slug = contestName
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '')
  return ['cronograma', slug, today].filter(Boolean).join('-') + '.csv'
}
