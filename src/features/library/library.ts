import type { Book, BookStatus, Goal, ReadingLog } from '../../lib/db'

export type BookWithLogs = Book & { reading_logs: ReadingLog[] }

export const STATUS_LABELS: Record<BookStatus, string> = {
  quero_ler: 'Quero ler',
  lendo: 'Lendo',
  lido: 'Lido',
}

/** Do mais novo para o mais antigo: pelo dia e, no mesmo dia, pelo registro. */
export const newestLogs = (logs: ReadingLog[]) =>
  [...logs].sort(
    (a, b) => b.read_on.localeCompare(a.read_on) || b.created_at.localeCompare(a.created_at),
  )

export type ReadingProgress = {
  /** null quando só se sabe a página e o livro não tem o total. */
  percent: number | null
  page: number | null
}

/** Até onde a leitura chegou: o último registro com página ou porcentagem. */
export function readingProgress(book: BookWithLogs): ReadingProgress {
  const last = newestLogs(book.reading_logs).find((l) => l.page !== null || l.percent !== null)
  if (!last) return { percent: 0, page: null }
  if (last.page === null) return { percent: Math.floor(last.percent ?? 0), page: null }
  if (!book.total_pages) return { percent: null, page: last.page }
  return {
    percent: Math.min(100, Math.floor((last.page / book.total_pages) * 100)),
    page: last.page,
  }
}

export function progressText({ percent, page }: ReadingProgress): string {
  if (page !== null) return `Página ${page}`
  return percent ? 'Lido até aqui' : 'Começando'
}

/** Página para quem sabe o total (ou já usava página); senão, porcentagem. */
export function defaultUnit(book: BookWithLogs): 'page' | 'percent' {
  const last = newestLogs(book.reading_logs).find((l) => l.page !== null || l.percent !== null)
  if (last) return last.page !== null ? 'page' : 'percent'
  return book.total_pages ? 'page' : 'percent'
}

/** Página: só inteiros, até o fim do livro. Porcentagem: 0 a 100, com vírgula ou ponto. */
export function parseProgress(
  text: string,
  unit: 'page' | 'percent',
  totalPages: number | null,
): { value: number } | { error: string } {
  const clean = text.trim().replace('%', '').trim()
  if (unit === 'page') {
    const value = Number(clean)
    if (!/^\d{1,6}$/.test(clean) || value > 100_000) return { error: 'Use o número da página.' }
    if (totalPages && value > totalPages) return { error: `Este livro tem ${totalPages} páginas.` }
    return { value }
  }
  const value = Number(clean.replace(',', '.'))
  if (!/^\d{1,3}([.,]\d{1,2})?$/.test(clean) || value > 100)
    return { error: 'Use um número de 0 a 100.' }
  return { value }
}

const lastDate = (b: BookWithLogs) =>
  newestLogs(b.reading_logs)[0]?.read_on ?? b.started_on ?? b.created_at

/** Lendo: a leitura mais recente antes. Lidos: o último terminado antes. Quero ler: o mais novo antes. */
export function shelf(books: BookWithLogs[], status: BookStatus): BookWithLogs[] {
  const key = (b: BookWithLogs) =>
    status === 'lendo' ? lastDate(b) : status === 'lido' ? (b.finished_on ?? '') : b.created_at
  return books
    .filter((b) => b.status === status)
    .sort((a, b) => key(b).localeCompare(key(a)) || b.created_at.localeCompare(a.created_at))
}

/** Livros que contam para a meta: os que têm a data de término no ano. */
export const finishedIn = (books: Book[], year: number) =>
  books.filter((b) => b.finished_on?.startsWith(`${year}-`))

const plural = (n: number) => (n === 1 ? 'livro' : 'livros')
export const goalTitle = (target: number) => `Ler ${target} ${plural(target)}`

/** Ao mudar a quantidade, só troca o título que o app escreveu. */
export const retitle = (goal: Pick<Goal, 'title'>, target: number) =>
  /^Ler \d+ livros?$/.test(goal.title) ? goalTitle(target) : goal.title

export function goalMessage(done: number, target: number): string {
  if (done >= target) return 'Olha só o quanto você avançou! Meta do ano alcançada.'
  const left = target - done
  return `${left === 1 ? 'Falta' : 'Faltam'} ${left} ${plural(left)}. A meta é sua, o ritmo também.`
}

/** Quantidade inteira de 1 até o limite; null se não for. */
export function parseCount(text: string, max: number): number | null {
  const value = Number(text.trim())
  return /^\d+$/.test(text.trim()) && value >= 1 && value <= max ? value : null
}
