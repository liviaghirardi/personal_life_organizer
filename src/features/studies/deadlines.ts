import { daysBetween, type ISODate, parseISODate } from '../../lib/dates'
import type { DeadlineKind } from '../../lib/db'

/** O que a tela precisa de cada prazo (vem do item da agenda). */
export type DeadlineLike = {
  kind: DeadlineKind
  items: {
    title: string
    date: string | null
    start_time: string | null
    item_completions: { occurrence_date: string }[]
  } | null
}

export const KIND_LABELS: Record<DeadlineKind, string> = {
  prova: 'Prova',
  trabalho: 'Trabalho',
  outro: 'Outro',
}

/** Lembretes oferecidos no formulário, em dias antes. */
export const REMIND_OPTIONS = [
  { days: 7, label: '1 semana antes' },
  { days: 3, label: '3 dias antes' },
  { days: 1, label: '1 dia antes' },
  { days: 0, label: 'No dia' },
] as const

export const DEFAULT_REMIND_DAYS = [3, 1]

export const isDone = (d: DeadlineLike) => Boolean(d.items?.item_completions.length)

export type Tone = 'feito' | 'atrasado' | 'urgente' | 'perto' | 'longe'

export type TimeLeft = { label: string; tone: Tone }

/**
 * Etiqueta de quanto falta: "Hoje", "Amanhã", "Faltam 5 dias",
 * "Atrasado há 2 dias" ou "Feito". A cor acompanha a urgência.
 */
export function timeLeft(d: DeadlineLike, today: ISODate): TimeLeft {
  if (isDone(d)) return { label: 'Feito', tone: 'feito' }
  const date = d.items?.date
  if (!date) return { label: 'Sem data', tone: 'longe' }
  const days = daysBetween(today, date)
  if (days < 0) {
    return {
      label: days === -1 ? 'Atrasado há 1 dia' : `Atrasado há ${-days} dias`,
      tone: 'atrasado',
    }
  }
  if (days === 0) return { label: 'Hoje', tone: 'urgente' }
  if (days === 1) return { label: 'Amanhã', tone: 'urgente' }
  return { label: `Faltam ${days} dias`, tone: days <= 3 ? 'perto' : 'longe' }
}

/** Por data (e horário); sem data vai para o fim. */
export function byDate<T extends DeadlineLike>(list: T[]): T[] {
  const key = (d: DeadlineLike) =>
    `${d.items?.date ?? '9999-99-99'} ${d.items?.start_time ?? '99:99'}`
  return [...list].sort((a, b) => key(a).localeCompare(key(b)))
}

/** O que ainda não foi feito, do mais urgente (atrasados primeiro) ao mais distante. */
export function upcoming<T extends DeadlineLike>(list: T[]): T[] {
  return byDate(list.filter((d) => !isDone(d)))
}

/** Na disciplina: pendentes por data e, no fim, os feitos. */
export function forCourse<T extends DeadlineLike>(list: T[]): T[] {
  return [...upcoming(list), ...byDate(list.filter(isDone))]
}

/**
 * Na agenda o título leva a disciplina ("P1 · FF"); dentro da disciplina,
 * mostra só "P1".
 */
export function titleInCourse(itemTitle: string, course: { code: string | null; name: string }) {
  const suffix = ` · ${course.code ?? course.name}`
  return itemTitle.endsWith(suffix) ? itemTitle.slice(0, -suffix.length) : itemTitle
}

/** "10/03", "10/03 · 23:59" ou "10/03/2028" (outro ano). */
export function deadlineWhen(date: ISODate | null, startTime: string | null, today: ISODate) {
  if (!date) return 'Sem data'
  const d = parseISODate(date)
  const day = `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`
  const year = date.slice(0, 4) === today.slice(0, 4) ? '' : `/${date.slice(0, 4)}`
  return `${day}${year}${startTime ? ` · ${startTime.slice(0, 5)}` : ''}`
}

/** [3, 1] → "Lembretes 3 dias e 1 dia antes"; [] → "Sem lembretes". */
export function remindersLabel(minutes: (number | null)[]): string {
  const days = [...new Set(minutes.filter((m): m is number => m !== null))]
    .sort((a, b) => b - a)
    .map((m) => Math.round(m / 1440))
  if (days.length === 0) return 'Sem lembretes'
  const join = (parts: string[]) =>
    parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}` : parts[0]
  const before = days.filter((d) => d > 0).map((d) => (d === 1 ? '1 dia' : `${d} dias`))
  const groups = [
    ...(before.length ? [`${join(before)} antes`] : []),
    ...(days.includes(0) ? ['no dia'] : []),
  ]
  return `${days.length === 1 ? 'Lembrete' : 'Lembretes'} ${join(groups)}`
}

export type DeadlineDraft = {
  title: string
  kind: DeadlineKind
  date: string
  time: string
  notes: string
  remindDays: number[]
}

export type DeadlineErrors = Partial<Record<'title' | 'date', string>>

export function validateDeadline(d: DeadlineDraft): DeadlineErrors {
  const errors: DeadlineErrors = {}
  if (!d.title.trim()) errors.title = 'Dê um nome para o prazo, como P1 ou Trabalho final.'
  if (!d.date) errors.date = 'Escolha a data do prazo.'
  return errors
}
