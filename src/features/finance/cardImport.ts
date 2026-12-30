/**
 * Importar a fatura do cartão em CSV: entender cada linha (compra, parcela,
 * estorno, pagamento), comparar com o que já está registrado e montar o que
 * vai ser salvo. Só contas, sem rede.
 */
import { addDays, type ISODate, makeISODate } from '../../lib/dates'
import type { CardPurchase, CreditCard } from '../../lib/db'
import { type ColumnMap, MAX_ROWS, norm, parseCsvDate, parseSignedCents } from './csvImport'
import {
  addMonths,
  type CardEntryKind,
  fromCents,
  installmentAmount,
  invoiceMonthFor,
  lastDayOfMonth,
  MAX_INSTALLMENTS,
  type MonthKey,
  monthOf,
  toCents,
} from './finance'

export type ImportCard = CreditCard & { dueDay: number | null }

/** Colunas que só as faturas têm; as outras a pessoa pode ajustar. */
type ExtraColumns = { installment: number | null; kind: number | null; note: number | null }

function extraColumns(rows: string[][], header: boolean): ExtraColumns {
  const names = header ? rows[0].map(norm) : []
  const find = (test: RegExp) => {
    const i = names.findIndex((n) => test.test(n))
    return i < 0 ? null : i
  }
  return { installment: find(/^parcela/), kind: find(/^tipo/), note: find(/^observa/) }
}

/** Uma linha da fatura, já entendida. Valores em centavos, positivos nas compras. */
export type InvoiceLine = {
  line: number
  date: ISODate
  description: string
  cents: number
  kind: CardEntryKind | 'pagamento'
  category: string | null
  number: number
  count: number
  /** Valor total da compra parcelada. */
  total: number
}
export type BadLine = { line: number; problem: string }

const INSTALLMENT = /(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})/

function parseInstallment(text: string): { number: number; count: number } | null {
  const m = INSTALLMENT.exec(text)
  if (!m) return null
  const [number, count] = [Number(m[1]), Number(m[2])]
  return number >= 1 && number <= count && count > 1 && count <= MAX_INSTALLMENTS
    ? { number, count }
    : null
}

/** Tira do nome o que é só do banco: "- Parcela 1/3" e "- NuPay". */
export const cleanName = (text: string) =>
  text
    .replace(/\s*-?\s*parcela\s+\d{1,2}\s*(\/|de)\s*\d{1,2}/i, '')
    .replace(/\s+-\s*nupay\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()

/** O mesmo lugar com nomes parecidos: "Uber - NuPay" e "Uber" são "uber". */
export const placeKey = (description: string) =>
  norm(cleanName(description))
    .replace(/^(estorno|reembolso|devolucao)( de)? /, '')
    .replace(/^\w{2,3}\*/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

function kindOf(cents: number, text: string): InvoiceLine['kind'] {
  if (cents > 0) return 'compra'
  if (/cashback/.test(text)) return 'cashback'
  if (/estorno|reembolso|devolucao/.test(text)) return 'estorno'
  // O pagamento desta fatura (ou da anterior) não faz parte do que foi gasto.
  // O antecipado abate a fatura antes de fechar: esse conta como crédito.
  if (/pagamento/.test(text) && !/antecipad|antes do fechamento/.test(text)) return 'pagamento'
  return 'credito'
}

/** Lê as linhas do arquivo, sem olhar para o cartão nem para o que já existe. */
export function readInvoice(
  rows: string[][],
  header: boolean,
  map: ColumnMap,
): (InvoiceLine | BadLine)[] {
  const extra = extraColumns(rows, header)
  const start = header ? 1 : 0
  const body = rows.slice(start, start + MAX_ROWS)
  const cell = (r: string[], col: number | null) => (col === null ? '' : (r[col] ?? '').trim())
  const values = body.map((r) => parseSignedCents(cell(r, map.amount)))
  // Alguns bancos mostram as compras como negativas: a maioria decide.
  const negatives = values.filter((v) => v !== null && v < 0).length
  const sign = negatives > values.length / 2 ? -1 : 1

  return body.map((r, i) => {
    const line = start + i + 1
    const date = parseCsvDate(cell(r, map.date))
    if (!date) return { line, problem: 'Data não reconhecida' }
    if (!values[i]) return { line, problem: 'Valor não reconhecido' }
    const cents = values[i] * sign
    const title = cell(r, map.description)
    const description = cleanName(title).slice(0, 200)
    if (!description) return { line, problem: 'Sem descrição' }
    const kind = kindOf(cents, norm(`${cell(r, extra.kind)} ${title}`))
    // Num nome qualquer, "3/4" só vale com a palavra parcela ou no fim.
    const inTitle = /parcela\s+(\d{1,2}\s*(?:\/|de)\s*\d{1,2})|(\d{1,2}\/\d{1,2})$/i.exec(title)
    const part =
      kind === 'compra'
        ? parseInstallment(cell(r, extra.installment) || (inTitle?.[1] ?? inTitle?.[2] ?? ''))
        : null
    const { number, count } = part ?? { number: 1, count: 1 }
    return {
      line,
      date,
      description,
      cents,
      kind,
      category: cell(r, map.category).slice(0, 60) || null,
      number,
      count,
      total: totalCents(cents, number, count, cell(r, extra.note)),
    }
  })
}

/** O total que o banco informa, se as parcelas dele fecham com a da linha. */
function totalCents(cents: number, number: number, count: number, note: string): number {
  const told = parseSignedCents(/total[^\d]*([\d.,]+)/i.exec(note)?.[1] ?? '')
  if (told && count > 1) {
    const each = toCents(installmentAmount(fromCents(told), count, number))
    if (Math.abs(each - cents) <= 2) return told
  }
  return cents * count
}

/** Fatura em que cai a maior parte das compras à vista do arquivo. */
export function guessInvoiceMonth(
  lines: (InvoiceLine | BadLine)[],
  card: ImportCard,
): MonthKey | null {
  const votes = new Map<MonthKey, number>()
  for (const l of lines) {
    if ('problem' in l || l.kind !== 'compra' || l.count > 1) continue
    const month = invoiceMonthFor(l.date, card.closing_day, card.dueDay)
    votes.set(month, (votes.get(month) ?? 0) + 1)
  }
  return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

// ------------------------------------------------------------------- categorias

/** Lugares comuns, para a primeira importação não vir toda sem categoria. */
const PLACES: [RegExp, string][] = [
  [/food|burger|mc ?donald|lanch|padaria|confeitaria|cafe|cantina|restaurante|pizz/, 'Alimentação'],
  [/supermercado|mercearia|atacad|assai|carrefour|hortifruti/, 'Alimentação'],
  [/^(uber|99|99 ?pop|99 ?app|cabify)\b/, 'Transporte'],
  [/^posto\b|estacionamento|sem parar/, 'Transporte'],
  [/drog(a|aria|asil)|farmac/, 'Saúde'],
  [/boticario|cabeleireir|sephora|salao/, 'Autocuidado'],
  [/google one|netflix|spotify|claude|youtube|disney|prime video/, 'Assinaturas'],
  [/tiktok|shopee|amazon|mercado livre|americanas|daiso|magalu|shein/, 'Compras'],
]

/** O que a pessoa já escolheu para o mesmo lugar; sem isso, um palpite pelo nome. */
export function suggestCategory(key: string, history: CardPurchase[]): string | null {
  if (!key) return null
  let partial: string | null = null
  // Das mais recentes para as mais antigas.
  for (const p of history) {
    if (!p.category) continue
    const known = placeKey(p.description)
    if (known === key) return p.category
    if (!partial && known.length >= 4 && ` ${key} `.includes(` ${known} `)) partial = p.category
  }
  return partial ?? PLACES.find(([test]) => test.test(key))?.[1] ?? null
}

// ------------------------------------------------------------------- prévia

export type ImportStatus = 'novo' | 'registrado' | 'anulado' | 'pagamento' | 'invalido'

export type ImportedPurchase = {
  kind: CardEntryKind
  description: string
  category: string | null
  amount: number
  installments: number
  purchased_on: ISODate
  first_invoice: ISODate
}
export type ImportRow =
  | (InvoiceLine & {
      status: Exclude<ImportStatus, 'invalido'>
      place: string
      purchase: ImportedPurchase
      /** O registro que já cobre esta linha. */
      existing: CardPurchase | null
      /** Parcelas avulsas que a compra parcelada vai cobrir. */
      replaces: CardPurchase[]
    })
  | (BadLine & { status: 'invalido' })

function shiftMonths(date: ISODate, n: number): ISODate {
  const [y, m] = addMonths(monthOf(date), n).split('-').map(Number)
  return makeISODate(y, m, Math.min(Number(date.slice(8)), lastDayOfMonth(y, m)))!
}

/** Parcela registrada como compra avulsa: "Tênis 3/4". */
function loosePart(p: CardPurchase) {
  return p.installments === 1 ? parseInstallment(p.description) : null
}

/**
 * Junta o arquivo com o que já existe no cartão. `history` são as compras de
 * todos os cartões, das mais recentes para as mais antigas.
 */
export function buildInvoicePreview(
  lines: (InvoiceLine | BadLine)[],
  card: ImportCard,
  month: MonthKey,
  history: CardPurchase[],
): ImportRow[] {
  // Cada registro responde por uma linha só: dois cafés iguais são duas compras.
  const free = new Set(history.filter((p) => p.card_id === card.id))
  const take = (test: (p: CardPurchase) => boolean) => {
    const found = [...free].find(test)
    if (found) free.delete(found)
    return found ?? null
  }
  const cancelled = cancelledLines(lines)

  /** Primeiro o mesmo dia, em todas as linhas; só depois um dia de diferença. */
  const existing = new Map<InvoiceLine, CardPurchase>()
  const good = lines.filter((l): l is InvoiceLine => !('problem' in l))
  const firstInvoice = (l: InvoiceLine) => `${addMonths(month, 1 - l.number)}-01`
  for (const days of [0, 1, -1])
    for (const l of good) {
      if (existing.has(l) || l.kind === 'pagamento' || cancelled.has(l)) continue
      const found =
        l.count > 1
          ? // O nome e os centavos podem ser outros: valem as parcelas e o mês.
            take(
              (p) =>
                p.installments === l.count &&
                p.first_invoice === firstInvoice(l) &&
                Math.abs(toCents(p.amount) - l.total) <= l.count,
            )
          : take(
              (p) =>
                p.installments === 1 &&
                !loosePart(p) &&
                toCents(p.amount) === l.cents &&
                p.purchased_on === addDays(l.date, days),
            )
      if (found) existing.set(l, found)
    }

  return lines.map((l): ImportRow => {
    if ('problem' in l) return { ...l, status: 'invalido' }
    const place = placeKey(l.description)
    const first = firstInvoice(l)
    const known = existing.get(l) ?? null
    const replaces: CardPurchase[] = []
    if (l.count > 1 && !known && !cancelled.has(l))
      for (const p of free) {
        const part = loosePart(p)
        if (
          part?.count === l.count &&
          Math.abs(toCents(p.amount) - l.cents) <= 2 &&
          p.first_invoice === `${addMonths(monthOf(first), part.number - 1)}-01`
        ) {
          free.delete(p)
          replaces.push(p)
        }
      }
    // Alguns bancos trazem o dia da cobrança da parcela, e não o da compra.
    const billed = l.number > 1 && invoiceMonthFor(l.date, card.closing_day, card.dueDay) >= month
    return {
      ...l,
      status: known
        ? 'registrado'
        : cancelled.has(l)
          ? 'anulado'
          : l.kind === 'pagamento'
            ? 'pagamento'
            : 'novo',
      place,
      existing: known,
      replaces,
      purchase: {
        kind: l.kind === 'pagamento' ? 'credito' : l.kind,
        // O nome que a pessoa deu vale mais que o do banco.
        description: replaces[0]
          ? replaces[0].description.replace(INSTALLMENT, '').replace(/[\s-]+$/, '') || l.description
          : l.description,
        category:
          replaces[0]?.category ??
          l.category ??
          (l.kind === 'compra' || l.kind === 'estorno' ? suggestCategory(place, history) : null),
        amount: fromCents(l.total),
        installments: l.count,
        purchased_on: billed ? shiftMonths(l.date, 1 - l.number) : l.date,
        first_invoice: first,
      },
    }
  })
}

/** Compra e estorno do mesmo lugar e valor, na mesma fatura: um anula o outro. */
function cancelledLines(lines: (InvoiceLine | BadLine)[]): Set<InvoiceLine> {
  const result = new Set<InvoiceLine>()
  const good = lines.filter((l): l is InvoiceLine => !('problem' in l))
  for (const back of good.filter((l) => l.kind === 'estorno')) {
    const bought = good.find(
      (l) =>
        l.kind === 'compra' &&
        !result.has(l) &&
        l.cents === -back.cents &&
        l.date <= back.date &&
        placeKey(l.description) === placeKey(back.description),
    )
    if (bought) result.add(bought).add(back)
  }
  return result
}

/** O que a fatura do banco soma, sem o pagamento dela. */
export const fileTotal = (rows: ImportRow[]) =>
  fromCents(
    rows.reduce(
      (sum, r) => sum + (r.status === 'invalido' || r.status === 'pagamento' ? 0 : r.cents),
      0,
    ),
  )
