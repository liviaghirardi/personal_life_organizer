import { csvFile, csvText } from '../../lib/csv'
import { type ISODate, weekdayIndex } from '../../lib/dates'
import { shortDate } from './contest'
import { PLAN_DAYS } from './schedule'
import type { ScheduleRow } from './scheduleRows'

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
