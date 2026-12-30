import type { CardPurchase, RecurringBillWithItem, Transaction } from '../../lib/db'
import type { ImportCard } from './cardImport'
import {
  commitments,
  comparisonText,
  invoiceDates,
  invoiceHistory,
  itemsOf,
  limitUsage,
  openInvoiceMonth,
  spendingBy,
} from './cardStats'

const TODAY = '2026-12-30'
const card: ImportCard = {
  id: 'k1',
  user_id: 'u',
  name: 'Roxo',
  closing_day: 9,
  credit_limit: 1000,
  cashback_balance: 0,
  dueDay: 18,
  created_at: '',
  updated_at: '',
}

let seq = 0
const buy = (o: Partial<CardPurchase> = {}): CardPurchase => ({
  id: `c${++seq}`,
  user_id: 'u',
  card_id: 'k1',
  kind: 'compra',
  description: 'Fone',
  category: 'Compras',
  amount: 100,
  installments: 1,
  purchased_on: '2026-12-10',
  first_invoice: '2027-01-01',
  last_invoice: '2027-01-01',
  created_at: '',
  updated_at: '',
  ...o,
})
const parcelado = buy({
  amount: 300,
  installments: 3,
  first_invoice: '2026-12-01',
  last_invoice: '2027-02-01',
})

describe('painel do cartão', () => {
  it('a fatura em aberto é a que recebe compras hoje; com vários, a que fecha antes', () => {
    expect(openInvoiceMonth([card], TODAY)).toBe('2027-01')
    expect(openInvoiceMonth([card, { ...card, closing_day: 31, dueDay: 10 }], TODAY)).toBe(
      '2027-01',
    )
    expect(openInvoiceMonth([card, { ...card, closing_day: 5 }], '2027-01-06')).toBe('2027-01')
    expect(openInvoiceMonth([], TODAY)).toBe('2026-12')
  })

  it('soma por categoria e lugar, com estorno e sem cashback', () => {
    const items = itemsOf(
      [
        buy({ kind: 'estorno', description: 'Estorno de Loja Sol', amount: -40 }),
        buy({ description: 'LOJA SOL - NuPay' }),
        buy({ description: 'Café', category: null, amount: 8 }),
        buy({ kind: 'cashback', description: 'Cashback', category: null, amount: -3 }),
      ],
      ['k1'],
      '2027-01',
    )
    expect(spendingBy(items, 'category')).toEqual([
      { key: 'compras', label: 'Compras', total: 60, count: 1 },
      { key: '', label: 'Sem categoria', total: 8, count: 1 },
    ])
    expect(spendingBy(items, 'place')[0]).toEqual({
      key: 'loja sol',
      label: 'LOJA SOL',
      total: 60,
      count: 1,
    })
  })

  it('a evolução corta as pontas vazias e separa o que ainda vem', () => {
    expect(invoiceHistory([parcelado], ['k1'], '2027-01', '2027-01')).toEqual([
      { month: '2026-12', total: 100, future: false },
      { month: '2027-01', total: 100, future: false },
      { month: '2027-02', total: 100, future: true },
    ])
    // Um mês distante continua no gráfico; filtrar não muda os meses.
    const far = invoiceHistory([parcelado], ['k1'], '2027-01', '2026-06')
    expect(far[0]).toEqual({ month: '2026-06', total: 0, future: false })
    const filter = { by: 'category', key: 'nada', label: 'Nada' } as const
    expect(
      invoiceHistory([parcelado], ['k1'], '2027-01', '2027-01', filter).map((p) => p.total),
    ).toEqual([0, 0, 0])
  })

  it('soma o que já está assumido depois da fatura em aberto', () => {
    expect(commitments([parcelado], ['k1'], '2026-12')).toEqual({ total: 200, until: '2027-02' })
    expect(commitments([parcelado], ['k1'], '2027-02')).toEqual({ total: 0, until: null })
    expect(commitments([parcelado], ['k2'], '2026-12')).toEqual({ total: 0, until: null })
  })

  it('compara com a fatura anterior, se houver', () => {
    expect(comparisonText(150, 100, '2027-01')).toBe('R$ 50,00 a mais que a de dezembro')
    expect(comparisonText(80, 100, '2027-01')).toBe('R$ 20,00 a menos que a de dezembro')
    expect(comparisonText(100, 100, '2027-01')).toBe('Igual à de dezembro')
    expect(comparisonText(100, 0, '2027-01')).toBeNull()
  })

  it('diz quando a fatura fecha e vence', () => {
    expect(invoiceDates(card, '2027-01', TODAY)).toBe('Fecha em 09/01, em 10 dias · vence 18/01')
    expect(invoiceDates(card, '2027-01', '2027-01-08')).toMatch(/^Fecha em 09\/01, amanhã/)
    expect(invoiceDates(card, '2027-01', '2027-01-09')).toMatch(/^Fechou em 09\/01/)
    // Vence no mês seguinte ao do fechamento.
    expect(invoiceDates({ ...card, closing_day: 25, dueDay: 5 }, '2027-02', TODAY)).toBe(
      'Fecha em 25/01, em 26 dias · vence 05/02',
    )
  })

  it('o limite usado soma as faturas não pagas e as parcelas que faltam', () => {
    const bill = { id: 'f1', item: { date: '2026-12-18' } } as RecurringBillWithItem
    const paid = { bill_id: 'f1', bill_due_on: '2026-12-18' } as Transaction
    expect(limitUsage(card, bill, [], [parcelado], TODAY)?.used).toBe(300)
    expect(limitUsage(card, bill, [paid], [parcelado], TODAY)).toEqual({
      limit: 1000,
      used: 200,
      free: 800,
      ratio: 0.2,
    })
    // Antes de a fatura entrar na agenda, conta como paga.
    const later = { ...bill, item: { date: '2027-02-18' } } as RecurringBillWithItem
    expect(limitUsage(card, later, [], [parcelado], TODAY)?.used).toBe(100)
    expect(limitUsage({ ...card, credit_limit: null }, bill, [], [], TODAY)).toBeNull()
  })
})
