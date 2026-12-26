/**
 * Feedbacks profissionais: ordem do histórico e agrupamento por mês.
 */
import type { ISODate } from '../../lib/dates'
import type { CareerFeedback } from '../../lib/db'

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

/** "dezembro de 2026". */
export function monthTitle(date: ISODate): string {
  const [y, m] = date.split('-')
  return `${MONTHS[Number(m) - 1]} de ${y}`
}

/** "23/12/2026". */
export function shortDate(date: ISODate): string {
  const [y, m, d] = date.split('-')
  return `${d}/${m}/${y}`
}

/** Do mais novo para o mais antigo: pela data e, no mesmo dia, pelo registro. */
export function sortFeedbacks(list: CareerFeedback[]): CareerFeedback[] {
  return [...list].sort(
    (a, b) =>
      b.received_on.localeCompare(a.received_on) || b.created_at.localeCompare(a.created_at),
  )
}

export type FeedbackMonth = { key: string; title: string; feedbacks: CareerFeedback[] }

/** Histórico em blocos por mês, mais recente primeiro. */
export function groupByMonth(list: CareerFeedback[]): FeedbackMonth[] {
  const groups: FeedbackMonth[] = []
  for (const f of sortFeedbacks(list)) {
    const key = f.received_on.slice(0, 7)
    const last = groups[groups.length - 1]
    if (last?.key === key) last.feedbacks.push(f)
    else groups.push({ key, title: monthTitle(f.received_on), feedbacks: [f] })
  }
  return groups
}

/** Autores já usados, para sugerir no formulário (sem repetir). */
export function authorSuggestions(list: CareerFeedback[]): string[] {
  const seen = new Map<string, string>()
  for (const f of sortFeedbacks(list)) {
    const key = f.author.trim().toLocaleLowerCase('pt-BR')
    if (!seen.has(key)) seen.set(key, f.author.trim())
  }
  return [...seen.values()]
}
