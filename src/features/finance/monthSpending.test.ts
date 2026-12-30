import type { CardPurchase, Transaction } from '../../lib/db'
import {
  historyRange,
  monthSpending,
  sourcesText,
  spendingByCategory,
  spendingComparison,
  spendingHistory,
  spendingTotal,
} from './monthSpending'

const tx = (id: string, over: Partial<Transaction> = {}): Transaction => ({
  id,
  user_id: 'u',
  kind: 'saida',
  amount: 10,
  description: id,
  category: null,
  occurred_on: '2026-12-10',
  notes: null,
  goal_id: null,
  account_id: null,
  is_reserve: false,
  pot_id: null,
  bill_id: null,
  bill_due_on: null,
  external_id: null,
  created_at: '',
  updated_at: '',
  ...over,
})
const buy = (id: string, over: Partial<CardPurchase> = {}): CardPurchase => ({
  id,
  user_id: 'u',
  card_id: 'k1',
  description: id,
  category: null,
  amount: 100,
  installments: 1,
  kind: 'compra',
  purchased_on: '2026-12-05',
  first_invoice: '2027-01-01',
  last_invoice: '2027-01-01',
  created_at: '',
  updated_at: '',
  ...over,
})

const data = {
  transactions: [
    tx('feira', { amount: 30, category: 'Alimentação', occurred_on: '2026-12-20' }),
    tx('fatura', { amount: 500, bill_id: 'f1', bill_due_on: '2026-12-18' }),
    tx('luz', { amount: 90, category: 'Contas', bill_id: 'b1', bill_due_on: '2026-12-10' }),
    tx('salário', { kind: 'entrada', amount: 2000 }),
    tx('cofrinho', { amount: 50, is_reserve: true }),
    tx('antes', { amount: 7, occurred_on: '2026-11-30' }),
  ],
  purchases: [
    buy('mercado', { amount: 200, category: ' alimentação' }),
    buy('estorno', { amount: -20, category: 'Alimentação', kind: 'estorno' }),
    buy('cashback', { amount: -15, kind: 'cashback' }),
    buy('sofá', { amount: 100, installments: 3, purchased_on: '2026-11-15' }),
  ],
  invoiceBillIds: new Set(['f1']),
}

describe('gastos do mês', () => {
  it('junta cartão e conta, sem a fatura, reservas, entradas e cashback', () => {
    const entries = monthSpending(data, '2026-12')
    expect(entries.map((e) => [e.id, e.amount])).toEqual([
      ['feira', 30],
      ['luz', 90],
      ['mercado', 200],
      ['estorno', -20],
      ['sofá', 33.33],
    ])
    expect(sourcesText(entries)).toBe('R$ 213,33 no cartão e R$ 120,00 na conta')
    expect(sourcesText([])).toBeNull()
  })

  it('soma por categoria, sem diferença de maiúsculas, com "sem categoria" no fim', () => {
    expect(
      spendingByCategory(monthSpending(data, '2026-12')).map((r) => [r.label, r.total, r.count]),
    ).toEqual([
      ['Alimentação', 210, 2],
      ['Contas', 90, 1],
      ['Sem categoria', 33.33, 1],
    ])
  })

  it('o gráfico para no mês atual e não anda ao tocar num mês dele', () => {
    expect(historyRange('2026-12', '2026-12')).toEqual({ from: '2026-07', to: '2026-12' })
    expect(historyRange('2026-08', '2026-12')).toEqual({ from: '2026-07', to: '2026-12' })
    expect(historyRange('2027-02', '2026-12')).toEqual({ from: '2026-09', to: '2027-02' })
    expect(historyRange('2026-03', '2026-12')).toEqual({ from: '2026-03', to: '2026-08' })
  })

  it('mês a mês, com as parcelas que ainda vêm e só uma categoria', () => {
    const range = historyRange('2027-01', '2026-12')
    expect(spendingHistory(data, range, '2027-01', '2026-12')).toEqual([
      { month: '2026-11', total: 40.34, future: false },
      { month: '2026-12', total: 333.33, future: false },
      { month: '2027-01', total: 33.33, future: true },
    ])
    // Filtrar não muda os meses.
    expect(
      spendingHistory(data, range, '2027-01', '2026-12', 'alimentação').map((p) => p.total),
    ).toEqual([0, 210, 0])
  })

  it('cada mês do gráfico bate com a lista do mês', () => {
    for (const p of spendingHistory(data, historyRange('2026-12', '2026-12'), '2026-12', '2026-12'))
      expect(p.total).toBe(spendingTotal(monthSpending(data, p.month)))
  })

  it('compara só meses que já terminaram', () => {
    expect(spendingComparison(80, 100, '2026-11', '2026-12')).toBe(
      'R$ 20,00 a menos que em outubro',
    )
    expect(spendingComparison(120, 100, '2026-11', '2026-12')).toBe(
      'R$ 20,00 a mais que em outubro',
    )
    expect(spendingComparison(80, 100, '2026-12', '2026-12')).toBeNull()
    expect(spendingComparison(80, 0, '2026-11', '2026-12')).toBeNull()
  })
})
