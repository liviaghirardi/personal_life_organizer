import { daysBetween, type ISODate, parseISODate } from '../../lib/dates'
import type { ContestDetail, TopicWithReviews } from './api'

export type Countdown =
  | { kind: 'none' }
  | { kind: 'future'; days: number; text: string }
  | { kind: 'today'; text: string }
  | { kind: 'past'; text: string }

/** Contagem regressiva para a prova. */
export function countdown(examDate: ISODate | null, today: ISODate): Countdown {
  if (!examDate) return { kind: 'none' }
  const days = daysBetween(today, examDate)
  if (days === 0) return { kind: 'today', text: 'A prova é hoje. Boa prova!' }
  if (days < 0) return { kind: 'past', text: `A prova foi em ${shortDate(examDate)}` }
  return { kind: 'future', days, text: days === 1 ? 'Falta 1 dia' : `Faltam ${days} dias` }
}

export function shortDate(date: ISODate): string {
  const d = parseISODate(date)
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`
}

export type Progress = { done: number; total: number; percent: number }

export function progress(topics: { studied_on: string | null }[]): Progress {
  const done = topics.filter((t) => t.studied_on).length
  const total = topics.length
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 }
}

export function contestProgress(subjects: { contest_topics: { studied_on: string | null }[] }[]) {
  return progress(subjects.flatMap((s) => s.contest_topics))
}

/**
 * Transforma o texto colado do edital em tópicos: uma linha por tópico,
 * sem marcadores ("1.", "a)", "-", "•") e sem linhas vazias ou repetidas.
 */
export function parseTopicList(text: string): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of text.split(/\r?\n|;/)) {
    const title = raw
      .replace(/^\s*(?:[-•*–]|\d+(?:\.\d+)*[.)]?|[a-z][.)])\s+/i, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[.;]$/, '')
      .slice(0, 300)
    const key = title.toLowerCase()
    if (!title || seen.has(key)) continue
    seen.add(key)
    result.push(title)
  }
  return result
}

/** Próxima posição numa lista ordenada. */
export function nextPosition(list: { position: number }[]): number {
  return list.reduce((max, x) => Math.max(max, x.position + 1), 0)
}

// ------------------------------------------------------------------- formulário

export type ContestDraft = {
  name: string
  organization: string
  role: string
  board: string
  exam_date: string
  notice_url: string
  notes: string
}

export type ContestErrors = Partial<Record<'name' | 'notice_url', string>>

/** Confere o formulário do concurso. */
export function validateContest(d: ContestDraft): ContestErrors {
  const errors: ContestErrors = {}
  if (!d.name.trim()) errors.name = 'Dê um nome para o concurso.'
  if (d.notice_url.trim() && !/^https?:\/\/\S+$/i.test(d.notice_url.trim())) {
    errors.notice_url = 'Use um link que comece com http:// ou https://.'
  }
  return errors
}

// ------------------------------------------------------------------- revisões

export const REVIEW_INTERVALS = [1, 7, 30] as const

export type ReviewStatus = { interval: number; itemId: string; date: ISODate; done: boolean }

export type ReviewRow = {
  topic: TopicWithReviews
  subject: string
  /** Uma posição para cada intervalo (1, 7, 30); null se não houver. */
  reviews: (ReviewStatus | null)[]
}

/** Linhas da tabela de revisões: tópicos com revisões, do estudo mais recente ao mais antigo. */
export function reviewRows(contest: ContestDetail): ReviewRow[] {
  const rows: ReviewRow[] = []
  for (const subject of contest.contest_subjects) {
    for (const topic of subject.contest_topics) {
      if (topic.topic_reviews.length === 0) continue
      rows.push({
        topic,
        subject: subject.name,
        reviews: REVIEW_INTERVALS.map((interval) => {
          const r = topic.topic_reviews.find((x) => x.interval_days === interval)
          if (!r?.items?.date) return null
          return {
            interval,
            itemId: r.item_id,
            date: r.items.date,
            done: r.items.item_completions.length > 0,
          }
        }),
      })
    }
  }
  return rows.sort(
    (a, b) =>
      (b.topic.studied_on ?? '').localeCompare(a.topic.studied_on ?? '') ||
      a.topic.title.localeCompare(b.topic.title),
  )
}
