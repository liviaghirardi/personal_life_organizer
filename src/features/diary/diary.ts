/** Contas e textos do diário: datas, trechos, busca e calendário. */
import { addDays, type ISODate, parseISODate, startOfWeek, todayISO } from '../../lib/dates'
import type { JournalEntry } from '../../lib/db'
import { type MonthKey, monthBounds, monthOf } from '../finance/finance'

/** O registro na lista: sem o documento do editor. */
export type EntrySummary = Pick<
  JournalEntry,
  'id' | 'entry_date' | 'title' | 'content_text' | 'is_important' | 'tags' | 'created_at'
>
/** O registro aberto. */
export type Entry = EntrySummary & Pick<JournalEntry, 'content'>

/** Convites para começar a escrever. */
export const PROMPTS = ['Pelo que agradeço hoje?', 'Um momento bom do dia', 'O que quero lembrar']

export const UNTITLED = 'Sem título'
export const entryTitle = (title: string) => title.trim() || UNTITLED

const longDay = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' })

/** "14 de dezembro", com o ano quando não é o de hoje. */
export function dayLabel(date: ISODate, today: ISODate): string {
  const label = longDay.format(parseISODate(date))
  return date.slice(0, 4) === today.slice(0, 4) ? label : `${label} de ${date.slice(0, 4)}`
}

/** "Segunda, 14 de dezembro". */
export function dayHeading(date: ISODate, today: ISODate): string {
  const name = weekday.format(parseISODate(date)).replace('-feira', '')
  return `${name[0]!.toUpperCase()}${name.slice(1)}, ${dayLabel(date, today)}`
}

/** "21h43 · noite". Vazio se foi escrito em outro dia: a hora não diria nada. */
export function timeLabel(createdAt: string, entryDate: ISODate): string {
  const at = new Date(createdAt)
  if (todayISO(at) !== entryDate) return ''
  const h = at.getHours()
  const period = h < 5 ? 'madrugada' : h < 12 ? 'manhã' : h < 18 ? 'tarde' : 'noite'
  return `${h}h${String(at.getMinutes()).padStart(2, '0')} · ${period}`
}

export function entriesLabel(count: number): string {
  if (count === 0) return 'Nenhum registro'
  return count === 1 ? '1 registro' : `${count} registros`
}

// --------------------------------------------------------------------- busca

/** Sem acento e em minúsculas, com o mesmo tamanho do texto original. */
function fold(text: string): string {
  let out = ''
  for (let i = 0; i < text.length; i++)
    out += text[i]!.normalize('NFD')[0]!.toLowerCase()[0] ?? text[i]
  return out
}

const words = (query: string) =>
  fold(query.normalize('NFC'))
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, 8)

/**
 * Busca digitada → filtro do banco. "#viagem" procura o marcador; o resto vira
 * começo de palavras. Só letras e números passam: nada digitado vira operador.
 */
export function parseSearch(
  query: string,
): { kind: 'none' } | { kind: 'tag'; tag: string } | { kind: 'text'; terms: string } {
  const text = query.trim()
  if (text.startsWith('#')) {
    const tag = normalizeTag(text)
    return tag ? { kind: 'tag', tag } : { kind: 'none' }
  }
  const list = words(text)
  return list.length
    ? { kind: 'text', terms: list.map((w) => `${w}:*`).join('&') }
    : { kind: 'none' }
}

/** Marcadores em minúsculas, para a busca achar sempre. */
export const normalizeTag = (tag: string) =>
  tag
    .trim()
    .replace(/^#+\s*/, '')
    .toLocaleLowerCase('pt-BR')

export type TextPart = { text: string; hit: boolean }

const EXCERPT = 140

/** Trecho do registro para a lista, em volta do que foi buscado, com os termos marcados. */
export function excerpt(contentText: string, query = ''): TextPart[] {
  const text = contentText.replace(/\s+/g, ' ').trim().normalize('NFC')
  if (!text) return []
  const terms = query.trim().startsWith('#') ? [] : words(query)
  const pattern = terms.length
    ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${terms.join('|')})[\\p{L}\\p{N}]*`, 'gu')
    : null
  const folded = pattern ? fold(text) : ''
  const first = pattern ? folded.search(pattern) : -1

  // Começa um pouco antes do primeiro termo, sem cortar palavra.
  let start = 0
  if (first > 60) start = text.lastIndexOf(' ', first - 30) + 1
  let end = Math.min(text.length, start + EXCERPT)
  if (end < text.length) {
    const space = text.lastIndexOf(' ', end)
    if (space > start + EXCERPT / 2) end = space
  }

  const parts: TextPart[] = []
  let at = start
  if (pattern) {
    for (const match of folded.slice(0, end).matchAll(pattern)) {
      if (match.index < start) continue
      if (match.index > at) parts.push({ text: text.slice(at, match.index), hit: false })
      at = match.index + match[0].length
      parts.push({ text: text.slice(match.index, at), hit: true })
    }
  }
  if (at < end) parts.push({ text: text.slice(at, end), hit: false })
  if (start > 0) parts.unshift({ text: '…', hit: false })
  if (end < text.length) parts.push({ text: '…', hit: false })
  return parts
}

// ---------------------------------------------------------------- calendário

export type CalendarDay = {
  date: ISODate
  inMonth: boolean
  count: number
  important: boolean
}

/** Semanas (de segunda a domingo) que cobrem o mês, com os registros de cada dia. */
export function calendarWeeks(month: MonthKey, entries: EntrySummary[]): CalendarDay[][] {
  const byDay = new Map<ISODate, { count: number; important: boolean }>()
  for (const e of entries) {
    const day = byDay.get(e.entry_date) ?? { count: 0, important: false }
    byDay.set(e.entry_date, {
      count: day.count + 1,
      important: day.important || e.is_important,
    })
  }
  const { from, to } = monthBounds(month)
  const weeks: CalendarDay[][] = []
  for (let monday = startOfWeek(from); monday <= to; monday = addDays(monday, 7)) {
    weeks.push(
      Array.from({ length: 7 }, (_, i) => {
        const date = addDays(monday, i)
        return {
          date,
          inMonth: monthOf(date) === month,
          ...(byDay.get(date) ?? { count: 0, important: false }),
        }
      }),
    )
  }
  return weeks
}

/** "14 de dezembro, 2 registros, momento importante". */
export function calendarDayLabel(day: CalendarDay, today: ISODate): string {
  return [
    dayLabel(day.date, today),
    entriesLabel(day.count).toLowerCase(),
    day.important && 'momento importante',
  ]
    .filter(Boolean)
    .join(', ')
}
