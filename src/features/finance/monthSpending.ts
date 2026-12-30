/**
 * Gastos do mês juntando cartão e conta, sem contar a fatura duas vezes: no
 * cartão vale a compra, parcela por parcela a partir do mês dela (a mesma regra
 * do orçamento), e o pagamento da fatura fica de fora.
 */
import type { ISODate } from '../../lib/dates'
import type { CardPurchase, Transaction } from '../../lib/db'
import type { HistoryPoint, Spending } from './cardStats'
import {
  addMonths,
  categoryKey,
  entryType,
  formatBRL,
  installmentAmount,
  type MonthKey,
  monthName,
  monthOf,
  monthsBetween,
  sumMoney,
} from './finance'

export type SpendingEntry = {
  id: string
  /** Chave da categoria; '' é "sem categoria". */
  key: string
  category: string | null
  description: string
  date: ISODate
  /** Negativo no estorno. */
  amount: number
} & (
  | { source: 'conta'; transaction: Transaction }
  | { source: 'cartao'; purchase: CardPurchase; number: number }
)

export type SpendingData = {
  transactions: Transaction[]
  purchases: CardPurchase[]
  /** Contas que são fatura de cartão. */
  invoiceBillIds: Set<string>
}

const keyOf = (category: string | null) => categoryKey(category ?? '')

/** Tudo o que foi gasto no mês, do mais recente para o mais antigo. */
export function monthSpending(data: SpendingData, month: MonthKey): SpendingEntry[] {
  const entries: SpendingEntry[] = []
  for (const t of data.transactions) {
    if (entryType(t) !== 'saida' || monthOf(t.occurred_on) !== month) continue
    if (t.bill_id && data.invoiceBillIds.has(t.bill_id)) continue
    entries.push({
      id: t.id,
      key: keyOf(t.category),
      category: t.category,
      description: t.description,
      date: t.occurred_on,
      amount: t.amount,
      source: 'conta',
      transaction: t,
    })
  }
  for (const p of data.purchases) {
    // Cashback e outros créditos abatem a fatura, mas não são gasto.
    if (p.kind !== 'compra' && p.kind !== 'estorno') continue
    const number = monthsBetween(monthOf(p.purchased_on), month) + 1
    if (number < 1 || number > p.installments) continue
    entries.push({
      id: p.id,
      key: keyOf(p.category),
      category: p.category,
      description: p.description,
      date: p.purchased_on,
      amount: installmentAmount(p.amount, p.installments, number),
      source: 'cartao',
      purchase: p,
      number,
    })
  }
  return entries.sort((a, b) => b.date.localeCompare(a.date))
}

export const spendingTotal = (entries: SpendingEntry[]) => sumMoney(entries.map((e) => e.amount))

/** Por categoria, da maior para a menor; sem categoria fica por último. */
export function spendingByCategory(entries: SpendingEntry[]): Spending[] {
  const groups = new Map<string, SpendingEntry[]>()
  for (const e of entries) groups.set(e.key, [...(groups.get(e.key) ?? []), e])
  return [...groups]
    .map(([key, group]) => ({
      key,
      label: group[0]!.category?.trim() || 'Sem categoria',
      total: spendingTotal(group),
      count: group.filter((e) => e.amount > 0).length,
    }))
    .sort((a, b) => Number(!a.key) - Number(!b.key) || b.total - a.total)
}

/** Meses antes do último que entram no gráfico. */
export const HISTORY_MONTHS = 5

/**
 * Seis meses, até o de hoje. Tocar num deles não anda com o gráfico; só andar
 * para fora dele, pela navegação, muda os meses.
 */
export function historyRange(month: MonthKey, current: MonthKey): { from: MonthKey; to: MonthKey } {
  const from = addMonths(current, -HISTORY_MONTHS)
  if (month > current) return { from: addMonths(month, -HISTORY_MONTHS), to: month }
  if (month < from) return { from: month, to: addMonths(month, HISTORY_MONTHS) }
  return { from, to: current }
}

/** Total de cada mês, sem os meses vazios do começo; `key` conta só uma categoria. */
export function spendingHistory(
  data: SpendingData,
  range: { from: MonthKey; to: MonthKey },
  selected: MonthKey,
  current: MonthKey,
  key: string | null = null,
): HistoryPoint[] {
  const points: (HistoryPoint & { empty: boolean })[] = []
  for (let m = range.from; m <= range.to; m = addMonths(m, 1)) {
    const entries = monthSpending(data, m)
    const total = spendingTotal(key === null ? entries : entries.filter((e) => e.key === key))
    points.push({ month: m, total, future: m > current, empty: entries.length === 0 })
  }
  const first = points.findIndex((p) => !p.empty || p.month === selected || p.month === current)
  return points
    .slice(Math.max(first, 0))
    .map(({ month, total, future }) => ({ month, total, future }))
}

/** "R$ 1.200,00 no cartão e R$ 300,00 na conta"; null quando veio tudo de um lugar só. */
export function sourcesText(entries: SpendingEntry[]): string | null {
  const from = (source: SpendingEntry['source']) => entries.filter((e) => e.source === source)
  const card = from('cartao')
  const account = from('conta')
  if (card.length === 0 && account.length === 0) return null
  if (account.length === 0) return 'Tudo no cartão'
  if (card.length === 0) return 'Tudo na conta'
  return `${formatBRL(spendingTotal(card))} no cartão e ${formatBRL(spendingTotal(account))} na conta`
}

/** Comparação com o mês anterior; só vale para mês que já terminou. */
export function spendingComparison(
  total: number,
  previous: number,
  month: MonthKey,
  current: MonthKey,
): string | null {
  if (month >= current || previous <= 0) return null
  const name = monthName(addMonths(month, -1))
  const difference = sumMoney([total, -previous])
  if (difference === 0) return `Igual a ${name}`
  return `${formatBRL(Math.abs(difference))} a ${difference > 0 ? 'mais' : 'menos'} que em ${name}`
}
