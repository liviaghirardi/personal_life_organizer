import { addDays, type ISODate } from '../../lib/dates'
import type { ContestDetail } from './api'
import { plannedFor } from './schedule'

export type ScheduleRow = {
  id: string
  contestId: string
  contest: string
  topicId: string
  /** Item da agenda, quando é uma revisão. */
  reviewItemId: string | null
  /** Dia marcado, ou o dia em que foi estudado. */
  date: ISODate | null
  subject: string
  topic: string
  kind: string
  minutes: number | null
  status: 'Feito' | 'Ficou para trás' | 'A fazer' | 'Sem dia marcado'
}

/** Estudos e revisões em ordem de data; os tópicos sem dia ficam no fim, na ordem do edital. */
export function scheduleRows(contest: ContestDetail, today: ISODate): ScheduleRow[] {
  const statusOf = (date: ISODate | null, done: boolean): ScheduleRow['status'] =>
    done ? 'Feito' : !date ? 'Sem dia marcado' : date < today ? 'Ficou para trás' : 'A fazer'
  const rows = contest.contest_subjects.flatMap((s) =>
    s.contest_topics.flatMap((t): ScheduleRow[] => {
      const row = {
        contestId: contest.id,
        contest: contest.name,
        topicId: t.id,
        subject: s.name,
        topic: t.title,
      }
      const date = t.studied_on ?? plannedFor(t)
      return [
        {
          ...row,
          id: t.id,
          reviewItemId: null,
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
                  id: r.item_id,
                  reviewItemId: r.item_id,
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

export type ScheduleWeek = {
  days: { date: ISODate; rows: ScheduleRow[]; minutes: number }[]
  /** O que ficou de antes desta semana. */
  late: ScheduleRow[]
  undated: ScheduleRow[]
  done: number
  total: number
  /** Minutos de estudo previstos na semana, feitos ou não. */
  minutes: number
}

/** Separa as linhas na semana que começa em `monday`. */
export function scheduleWeek(rows: ScheduleRow[], monday: ISODate): ScheduleWeek {
  const minutesOf = (list: ScheduleRow[]) => list.reduce((sum, r) => sum + (r.minutes ?? 0), 0)
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i)
    const list = rows.filter((r) => r.date === date)
    return { date, rows: list, minutes: minutesOf(list) }
  })
  const week = days.flatMap((d) => d.rows)
  return {
    days,
    late: rows.filter((r) => r.status === 'Ficou para trás' && r.date !== null && r.date < monday),
    undated: rows.filter((r) => r.date === null),
    done: week.filter((r) => r.status === 'Feito').length,
    total: week.length,
    minutes: minutesOf(week),
  }
}
