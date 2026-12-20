import type { ISODate } from '../../lib/dates'
import type { QuestionLog } from '../../lib/db'

type Log = Pick<QuestionLog, 'subject_id' | 'logged_on' | 'correct' | 'wrong'>

export type Level = 'otimo' | 'bom' | 'reforcar'

/** Faixas de desempenho: 80% ou mais, de 60% a 79%, abaixo de 60%. */
export function levelFor(percent: number): Level {
  if (percent >= 80) return 'otimo'
  if (percent >= 60) return 'bom'
  return 'reforcar'
}

export const LEVEL_LABELS: Record<Level, string> = {
  otimo: 'Muito bem',
  bom: 'No caminho',
  reforcar: 'Vale reforçar',
}

export type Score = { correct: number; wrong: number; total: number; percent: number | null }

export function score(logs: Pick<Log, 'correct' | 'wrong'>[]): Score {
  const correct = logs.reduce((n, l) => n + l.correct, 0)
  const wrong = logs.reduce((n, l) => n + l.wrong, 0)
  const total = correct + wrong
  return { correct, wrong, total, percent: total ? Math.round((correct / total) * 100) : null }
}

/** Desempenho de cada matéria, na ordem das matérias. */
export function bySubject<S extends { id: string }>(subjects: S[], logs: Log[]) {
  return subjects.map((subject) => ({
    subject,
    score: score(logs.filter((l) => l.subject_id === subject.id)),
  }))
}

export type DayHistory = Score & { date: ISODate }

/** Histórico por data, do dia mais recente ao mais antigo. */
export function byDate(logs: Log[]): DayHistory[] {
  const days = new Map<ISODate, Log[]>()
  for (const l of logs) days.set(l.logged_on, [...(days.get(l.logged_on) ?? []), l])
  return [...days.entries()]
    .map(([date, list]) => ({ date, ...score(list) }))
    .sort((a, b) => b.date.localeCompare(a.date))
}
