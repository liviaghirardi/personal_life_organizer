/**
 * Autoavaliação mensal: quais meses dá para avaliar e quando cai o lembrete.
 * O mês é guardado como o dia 1 (AAAA-MM-01).
 */
import { addDays, type ISODate } from '../../lib/dates'
import type { SelfReview } from '../../lib/db'

/** Os três campos do modelo, na ordem em que aparecem. */
export const REVIEW_FIELDS = [
  { key: 'went_well', label: 'No que fui bem' },
  { key: 'to_improve', label: 'O que melhorar' },
  { key: 'goal', label: 'Meta para o próximo mês' },
] as const

/** Quantos meses para trás dá para avaliar, contando o atual. */
const MONTHS_BACK = 12
/** Até este dia, "fazer a autoavaliação" ainda sugere o mês que acabou. */
const GRACE_DAYS = 7

export function monthStart(date: ISODate): ISODate {
  return `${date.slice(0, 7)}-01`
}

export function previousMonth(month: ISODate): ISODate {
  return monthStart(addDays(monthStart(month), -1))
}

/** Último dia do mês da data: quando o lembrete aparece. */
export function monthEnd(date: ISODate): ISODate {
  // Dia 1 + 31 dias cai sempre no mês seguinte.
  return addDays(monthStart(addDays(monthStart(date), 31)), -1)
}

/** Meses ainda sem autoavaliação, do atual para trás. */
export function openMonths(reviews: Pick<SelfReview, 'month'>[], today: ISODate): ISODate[] {
  const done = new Set(reviews.map((r) => r.month))
  const months: ISODate[] = []
  let month = monthStart(today)
  for (let i = 0; i < MONTHS_BACK; i++) {
    if (!done.has(month)) months.push(month)
    month = previousMonth(month)
  }
  return months
}

/** Mês sugerido: o atual ou, nos primeiros dias, o que acabou de terminar. */
export function suggestedMonth(open: ISODate[], today: ISODate): ISODate | undefined {
  const last = previousMonth(today)
  if (Number(today.slice(8)) <= GRACE_DAYS && open.includes(last)) return last
  return open[0]
}

export function sortReviews(reviews: SelfReview[]): SelfReview[] {
  return [...reviews].sort((a, b) => b.month.localeCompare(a.month))
}

/** A meta que a pessoa se deu no mês anterior ao avaliado ('' se não houver). */
export function previousGoal(
  reviews: Pick<SelfReview, 'month' | 'goal'>[],
  month: ISODate,
): string {
  return reviews.find((r) => r.month === previousMonth(month))?.goal ?? ''
}
