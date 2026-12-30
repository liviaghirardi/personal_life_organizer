/**
 * Importar extrato em CSV: ler o arquivo, adivinhar as colunas, transformar
 * cada linha em lançamento e marcar o que já está registrado.
 */
import { type ISODate, makeISODate } from '../../lib/dates'
import type { NewTransaction, Transaction, TransactionKind } from '../../lib/db'
import { fromCents, toCents } from './finance'

/** Arquivos maiores que isso não são extrato de pessoa física. */
export const MAX_CSV_BYTES = 2 * 1024 * 1024
export const MAX_ROWS = 2000
/** Mesmo teto do numeric(12, 2) do banco. */
const MAX_CENTS = 9_999_999_999_99

// ------------------------------------------------------------------- arquivo

/**
 * Texto do arquivo. Bancos brasileiros ainda exportam em Latin-1 (Windows-1252):
 * tenta UTF-8 e, se não for válido, cai para ele.
 */
export function decodeCsv(bytes: ArrayBuffer): string {
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes)
  }
  return text.replace(/^\uFEFF/, '')
}

/** Separador mais provável: ponto e vírgula (comum no Brasil), vírgula ou tab. */
export function detectDelimiter(text: string): string {
  // Lê as primeiras linhas com cada separador (respeitando aspas) e fica com o
  // que divide em mais colunas, do mesmo jeito em todas.
  const sample = text.slice(0, 8000)
  let best = ','
  let bestScore = -1
  for (const d of [';', ',', '\t']) {
    const counts = parseCsv(sample, d)
      .slice(0, 10)
      .map((r) => r.length)
    if (counts.length === 0) continue
    const min = Math.min(...counts)
    if (min < 2) continue
    const score = min * 10 - (Math.max(...counts) - min)
    if (score > bestScore) {
      best = d
      bestScore = score
    }
  }
  return best
}

/** CSV com aspas ("a;b" e "" para aspas dentro do campo) e quebra de linha em campo. */
export function parseCsv(text: string, delimiter = detectDelimiter(text)): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += c
    } else if (c === '"') quoted = true
    else if (c === delimiter) {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.map((r) => r.map((v) => v.trim())).filter((r) => r.some((v) => v !== ''))
}

/** Lê o arquivo escolhido; o erro já vem na voz do LUNÉ. */
export async function readCsv(file: File): Promise<string[][]> {
  if (file.size > MAX_CSV_BYTES)
    throw new Error('O arquivo passa de 2 MB. Exporte um período menor.')
  const rows = parseCsv(decodeCsv(await file.arrayBuffer()))
  if (rows.length === 0) throw new Error('O arquivo está vazio.')
  if (Math.max(...rows.map((r) => r.length)) < 2)
    throw new Error('Não encontramos colunas nesse arquivo. Ele é mesmo um CSV?')
  return rows
}

// ------------------------------------------------------------------- valores

/** Data do extrato: 05/12/2026, 05/12/26, 5-12-2026 ou 2026-12-05. */
export function parseCsvDate(text: string): ISODate | null {
  const s = text.trim()
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(s)
  if (m) return makeISODate(Number(m[1]), Number(m[2]), Number(m[3]))
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s)
  if (!m) return null
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
  return makeISODate(year, Number(m[2]), Number(m[1]))
}

/**
 * Valor com sinal, em centavos: "-1.234,56", "1234.56", "R$ -10,00",
 * "(10,00)" e "10,00 D" são negativos. Null se não for um valor.
 */
export function parseSignedCents(text: string): number | null {
  let s = text.replace(/R\$/gi, '').replace(/\s/g, '')
  if (!s) return null
  let negative = false
  if (/^\(.*\)$/.test(s)) {
    negative = true
    s = s.slice(1, -1)
  }
  if (/[DC]$/i.test(s)) {
    negative = /D$/i.test(s)
    s = s.slice(0, -1)
  }
  if (/^[-+]/.test(s)) {
    negative = s[0] === '-'
    s = s.slice(1)
  } else if (/-$/.test(s)) {
    negative = true
    s = s.slice(0, -1)
  }
  if (!/^[\d.,]+$/.test(s)) return null
  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  if (lastComma > lastDot) {
    // Vírgula decimal: pontos são de milhar.
    if (!/^\d{1,3}(\.\d{3})*,\d{1,2}$|^\d+,\d{1,2}$/.test(s)) return null
    s = s.replace(/\./g, '').replace(',', '.')
  } else if (lastDot > -1 && lastComma > -1) {
    // 1,234.56
    if (!/^\d{1,3}(,\d{3})*\.\d{1,2}$/.test(s)) return null
    s = s.replace(/,/g, '')
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '')
  } else if (!/^\d+(\.\d{1,2})?$/.test(s)) {
    return null
  }
  const cents = Math.round(Number(s) * 100)
  return negative ? -cents : cents
}

// ------------------------------------------------------------------- colunas

export type ColumnMap = {
  date: number | null
  description: number | null
  amount: number | null
  category: number | null
}

/** Sem acentos nem maiúsculas, para comparar textos. */
export const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

const HINTS: Record<keyof ColumnMap, RegExp> = {
  date: /^data\b|^date$|^dt\b/,
  description: /descri|historico|^memo$|estabelecimento|^titulo$|^title$|^lancamento$/,
  amount: /^valor|^amount$|^quantia|^montante/,
  category: /categoria|^category$/,
}

/** Se a primeira linha parece cabeçalho (nenhuma coluna com data e valor juntos). */
export function hasHeader(rows: string[][]): boolean {
  const first = rows[0]
  if (!first) return false
  const hasDate = first.some((c) => parseCsvDate(c))
  const hasAmount = first.some((c) => parseSignedCents(c) !== null)
  return !(hasDate && hasAmount)
}

/**
 * Palpite de colunas: pelo nome do cabeçalho e, sem ele, pelo conteúdo
 * (a coluna com datas, a com valores e a de texto mais longo).
 */
export function guessColumns(rows: string[][], header: boolean): ColumnMap {
  const map: ColumnMap = { date: null, description: null, amount: null, category: null }
  const width = Math.max(0, ...rows.map((r) => r.length))
  if (header) {
    const names = rows[0].map(norm)
    for (const key of ['date', 'amount', 'category', 'description'] as const) {
      const i = names.findIndex((n, idx) => HINTS[key].test(n) && !Object.values(map).includes(idx))
      if (i >= 0) map[key] = i
    }
  }
  const body = rows.slice(header ? 1 : 0, (header ? 1 : 0) + 20)
  const share = (col: number, test: (v: string) => boolean) =>
    body.length ? body.filter((r) => r[col] && test(r[col])).length / body.length : 0
  const taken = () => Object.values(map).filter((v): v is number => v !== null)
  if (map.date === null) {
    for (let c = 0; c < width; c++)
      if (!taken().includes(c) && share(c, (v) => parseCsvDate(v) !== null) >= 0.8) {
        map.date = c
        break
      }
  }
  if (map.amount === null) {
    // A primeira coluna com valores; o saldo, quando vem, costuma ficar depois.
    for (let c = 0; c < width; c++)
      if (!taken().includes(c) && share(c, (v) => parseSignedCents(v) !== null) >= 0.8) {
        map.amount = c
        break
      }
  }
  if (map.description === null) {
    let best = -1
    let bestLen = 0
    for (let c = 0; c < width; c++) {
      if (taken().includes(c)) continue
      const len = body.reduce((sum, r) => sum + (r[c]?.length ?? 0), 0)
      if (len > bestLen) {
        best = c
        bestLen = len
      }
    }
    if (best >= 0) map.description = best
  }
  return map
}

// ------------------------------------------------------------------- prévia

export type RowStatus = 'novo' | 'duplicado' | 'invalido'

export type PreviewRow = {
  /** Linha no arquivo, contando do 1 (para a pessoa achar no extrato). */
  line: number
  status: RowStatus
  /** Por que a linha não pode entrar. */
  problem?: string
  transaction?: NewTransaction & { kind: TransactionKind; amount: number; occurred_on: ISODate }
}

/** Mesma data, valor, tipo e descrição (sem diferença de espaços e maiúsculas). */
export function duplicateKey(t: {
  occurred_on: string
  amount: number
  kind: TransactionKind
  description: string
}): string {
  const description = norm(t.description).replace(/\s+/g, ' ')
  return `${t.occurred_on}|${toCents(t.amount)}|${t.kind}|${description}`
}

/**
 * Transforma as linhas em lançamentos. Um lançamento igual a um já registrado
 * vira duplicado; se o banco já tem dois iguais (dois cafés no mesmo dia) e o
 * arquivo traz três, só o terceiro é novo.
 */
export function buildPreview(
  rows: string[][],
  header: boolean,
  map: ColumnMap,
  existing: Pick<Transaction, 'occurred_on' | 'amount' | 'kind' | 'description'>[],
  options: { invertSign?: boolean } = {},
): PreviewRow[] {
  const remaining = new Map<string, number>()
  for (const t of existing) {
    const key = duplicateKey(t)
    remaining.set(key, (remaining.get(key) ?? 0) + 1)
  }
  const start = header ? 1 : 0
  return rows.slice(start, start + MAX_ROWS).map((r, i) => {
    const line = start + i + 1
    const cell = (col: number | null) => (col === null ? '' : (r[col] ?? '').trim())
    const date = parseCsvDate(cell(map.date))
    if (!date) return { line, status: 'invalido', problem: 'Data não reconhecida' }
    let cents = parseSignedCents(cell(map.amount))
    if (cents === null || cents === 0)
      return { line, status: 'invalido', problem: 'Valor não reconhecido' }
    if (options.invertSign) cents = -cents
    const description = cell(map.description).replace(/\s+/g, ' ').slice(0, 200)
    if (!description) return { line, status: 'invalido', problem: 'Sem descrição' }
    const category = cell(map.category).slice(0, 60) || null
    if (Math.abs(cents) > MAX_CENTS)
      return { line, status: 'invalido', problem: 'Valor grande demais' }
    const transaction = {
      kind: (cents < 0 ? 'saida' : 'entrada') as TransactionKind,
      amount: fromCents(Math.abs(cents)),
      description,
      category,
      occurred_on: date,
    }
    const key = duplicateKey(transaction)
    const left = remaining.get(key) ?? 0
    if (left > 0) {
      remaining.set(key, left - 1)
      return { line, status: 'duplicado', transaction }
    }
    return { line, status: 'novo', transaction }
  })
}

/** Primeira e última data válidas da prévia, para buscar o que já está registrado. */
export function dateRange(
  rows: string[][],
  header: boolean,
  map: ColumnMap,
): { from: ISODate; to: ISODate } | null {
  let from: ISODate | null = null
  let to: ISODate | null = null
  for (const r of rows.slice(header ? 1 : 0, (header ? 1 : 0) + MAX_ROWS)) {
    const d = map.date === null ? null : parseCsvDate(r[map.date] ?? '')
    if (!d) continue
    if (!from || d < from) from = d
    if (!to || d > to) to = d
  }
  return from && to ? { from, to } : null
}
