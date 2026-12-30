/**
 * Painel do cartão: gastos por categoria e lugar, evolução das faturas,
 * parcelas já assumidas, cashback e limite. Só contas, sem rede.
 */
import { daysBetween, type ISODate } from '../../lib/dates'
import type { CardPurchase, CreditCard, RecurringBillWithItem, Transaction } from '../../lib/db'
import { cleanName, type ImportCard, placeKey } from './cardImport'
import {
  addMonths,
  categoryKey,
  dueDateIn,
  formatBRL,
  invoiceClosing,
  type InvoiceItem,
  invoiceItems,
  invoiceMonthFor,
  invoiceTotal,
  type MonthKey,
  monthName,
  monthOf,
  shortDate,
  sumMoney,
} from './finance'

/** Compras e parcelas de vários cartões na fatura do mês, das mais recentes às mais antigas. */
export const itemsOf = (purchases: CardPurchase[], cardIds: string[], month: MonthKey) =>
  cardIds
    .flatMap((id) => invoiceItems(purchases, id, month))
    .sort((a, b) => b.purchase.purchased_on.localeCompare(a.purchase.purchased_on))

const totalOf = (items: InvoiceItem[]) => sumMoney(items.map((i) => i.amount))

/** Fatura que está recebendo compras hoje; com vários cartões, a que fecha antes. */
export function openInvoiceMonth(cards: ImportCard[], today: ISODate): MonthKey {
  const months = cards.map((c) => invoiceMonthFor(today, c.closing_day, c.dueDay)).sort()
  return months[0] ?? monthOf(today)
}

// ------------------------------------------------------------------- gastos

export type SpendingBy = 'category' | 'place'
export type SpendingFilter = { by: SpendingBy; key: string; label: string }
export type Spending = { key: string; label: string; total: number; count: number }

/** Compras e estornos são gasto; cashback e outros créditos, não. */
const isSpending = (p: CardPurchase) => p.kind === 'compra' || p.kind === 'estorno'

const keyOf = (p: CardPurchase, by: SpendingBy) =>
  by === 'category'
    ? categoryKey(p.category ?? '')
    : placeKey(p.description) || categoryKey(p.description)

export const matchesFilter = (p: CardPurchase, filter: SpendingFilter | null) =>
  !filter || (isSpending(p) && keyOf(p, filter.by) === filter.key)

/** Gastos da fatura somados por categoria ou lugar, do maior para o menor. */
export function spendingBy(items: InvoiceItem[], by: SpendingBy): Spending[] {
  const groups = new Map<string, InvoiceItem[]>()
  for (const item of items) {
    if (!isSpending(item.purchase)) continue
    const key = keyOf(item.purchase, by)
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  const labelOf = (group: InvoiceItem[]) => {
    // O nome vem de uma compra: o do estorno começa com "Estorno de".
    const { purchase } = group.find((i) => i.purchase.kind === 'compra') ?? group[0]!
    return by === 'category'
      ? (purchase.category ?? 'Sem categoria')
      : cleanName(purchase.description)
  }
  return [...groups]
    .map(([key, group]) => ({
      key,
      label: labelOf(group),
      total: totalOf(group),
      count: group.filter((i) => i.purchase.kind === 'compra').length,
    }))
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'pt-BR'))
}

// ------------------------------------------------------------------- evolução

export type HistoryPoint = {
  month: MonthKey
  total: number
  /** Depois da fatura em aberto: só o que já foi assumido em parcelas. */
  future: boolean
}

const PAST = 5
const FUTURE = 6

/**
 * Faturas de até 5 meses antes a 6 depois da que está em aberto, sem as pontas
 * vazias. O mês escolhido sempre aparece.
 */
export function invoiceHistory(
  purchases: CardPurchase[],
  cardIds: string[],
  open: MonthKey,
  selected: MonthKey,
  filter: SpendingFilter | null = null,
): HistoryPoint[] {
  const points = (list: CardPurchase[]) => {
    const result: HistoryPoint[] = []
    const first = selected < addMonths(open, -PAST) ? selected : addMonths(open, -PAST)
    const last = selected > addMonths(open, FUTURE) ? selected : addMonths(open, FUTURE)
    for (let m = first; m <= last && result.length < 36; m = addMonths(m, 1))
      result.push({ month: m, total: totalOf(itemsOf(list, cardIds, m)), future: m > open })
    return result
  }
  // As pontas saem de todas as compras: filtrar não muda os meses do gráfico.
  const all = points(purchases)
  const keep = (p: HistoryPoint) => p.total !== 0 || p.month === open || p.month === selected
  const from = all.findIndex(keep)
  const to = all.findLastIndex(keep)
  return (filter ? points(purchases.filter((p) => matchesFilter(p, filter))) : all).slice(
    from,
    to + 1,
  )
}

/** Quanto das próximas faturas já está tomado, e até quando. */
export function commitments(purchases: CardPurchase[], cardIds: string[], open: MonthKey) {
  const last = purchases
    .filter((p) => cardIds.includes(p.card_id))
    .reduce((max, p) => (p.last_invoice > max ? p.last_invoice : max), '')
  const totals: number[] = []
  for (let m = addMonths(open, 1); last && m <= monthOf(last); m = addMonths(m, 1))
    totals.push(totalOf(itemsOf(purchases, cardIds, m)))
  return { total: sumMoney(totals), until: totals.length ? monthOf(last) : null }
}

/** Cashback guardado nos cartões, e o que já foi resgatado abatendo faturas. */
export function cashbackTotals(cards: CreditCard[], purchases: CardPurchase[]) {
  const ids = cards.map((c) => c.id)
  return {
    balance: sumMoney(cards.map((c) => c.cashback_balance)),
    redeemed: sumMoney(
      purchases
        .filter((p) => p.kind === 'cashback' && ids.includes(p.card_id))
        .map((p) => -p.amount),
    ),
  }
}

// ------------------------------------------------------------------- fatura

/** "R$ 50,00 a mais que a de dezembro"; null sem fatura anterior para comparar. */
export function comparisonText(total: number, previous: number, month: MonthKey): string | null {
  if (previous <= 0) return null
  const name = monthName(addMonths(month, -1))
  const difference = sumMoney([total, -previous])
  if (difference === 0) return `Igual à de ${name}`
  return `${formatBRL(Math.abs(difference))} a ${difference > 0 ? 'mais' : 'menos'} que a de ${name}`
}

/** "Fecha em 11/01, em 12 dias · vence 18/01". */
export function invoiceDates(card: ImportCard, month: MonthKey, today: ISODate): string {
  const closes = invoiceClosing(month, card.closing_day, card.dueDay)
  const days = daysBetween(today, closes)
  const wait = days === 1 ? ', amanhã' : days <= 45 ? `, em ${days} dias` : ''
  return [
    // No dia do fechamento as compras já vão para a próxima.
    days > 0 ? `Fecha em ${shortDate(closes)}${wait}` : `Fechou em ${shortDate(closes)}`,
    card.dueDay ? `vence ${shortDate(dueDateIn(month, card.dueDay))}` : 'sem vencimento na agenda',
  ].join(' · ')
}

/**
 * Limite usado: tudo o que está nas faturas ainda não pagas, inclusive as
 * parcelas que faltam. Faturas de antes de o cartão entrar na agenda contam
 * como pagas.
 */
export function limitUsage(
  card: CreditCard,
  bill: RecurringBillWithItem | undefined,
  payments: Transaction[],
  purchases: CardPurchase[],
  today: ISODate,
): { limit: number; used: number; free: number; ratio: number } | null {
  const limit = card.credit_limit
  if (!limit) return null
  const own = purchases.filter((p) => p.card_id === card.id)
  const paid = new Set(
    payments.filter((t) => bill && t.bill_id === bill.id).map((t) => t.bill_due_on?.slice(0, 7)),
  )
  const start = monthOf(bill?.item?.date ?? today)
  const last = own.reduce((max, p) => (p.last_invoice > max ? p.last_invoice : max), '')
  const totals: number[] = []
  for (let m = start; last && m <= monthOf(last); m = addMonths(m, 1))
    if (!paid.has(m)) totals.push(invoiceTotal(own, card.id, m))
  const used = Math.max(0, sumMoney(totals))
  return { limit, used, free: sumMoney([limit, -used]), ratio: used / limit }
}
