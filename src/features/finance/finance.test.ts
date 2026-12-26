import type { Budget, RecurringBillWithItem, Transaction } from '../../lib/db'
import {
  addMonths,
  billsOfMonth,
  budgetLevel,
  budgetMeta,
  budgetUsage,
  categorySuggestions,
  dueDateIn,
  formatBRL,
  monthBounds,
  monthLabel,
  moneyInput,
  nextDueDate,
  parseMoney,
  summarizeMonth,
  transactionsOfMonth,
} from './finance'

let seq = 0
function tx(overrides: Partial<Transaction> = {}): Transaction {
  seq++
  return {
    id: `t${seq}`,
    user_id: 'u',
    kind: 'saida',
    amount: 10,
    description: 'Mercado',
    category: null,
    occurred_on: '2026-12-10',
    notes: null,
    goal_id: null,
    bill_id: null,
    bill_due_on: null,
    created_at: `2026-12-01T00:00:${String(seq).padStart(2, '0')}Z`,
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

function bill(overrides: Partial<RecurringBillWithItem> = {}): RecurringBillWithItem {
  return {
    id: 'b1',
    user_id: 'u',
    name: 'Celular',
    amount: 49.9,
    category: 'Contas',
    due_day: 20,
    item_id: 'i1',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    item: { id: 'i1', date: '2026-11-20', rrule: 'FREQ=MONTHLY;BYMONTHDAY=20', archived_at: null },
    ...overrides,
  }
}

describe('parseMoney', () => {
  it('entende os jeitos comuns de escrever um valor', () => {
    expect(parseMoney('49,90')).toBe(4990)
    expect(parseMoney('49,9')).toBe(4990)
    expect(parseMoney('R$ 1.234,56')).toBe(123456)
    expect(parseMoney('1.234')).toBe(123400)
    expect(parseMoney('12.5')).toBe(1250)
    expect(parseMoney('800')).toBe(80000)
  })

  it('recusa o que não é valor', () => {
    expect(parseMoney('')).toBeNull()
    expect(parseMoney('0')).toBeNull()
    expect(parseMoney('0,00')).toBeNull()
    expect(parseMoney('-10')).toBeNull()
    expect(parseMoney('abc')).toBeNull()
    expect(parseMoney('10,999')).toBeNull()
    expect(parseMoney('1,2,3')).toBeNull()
    expect(parseMoney('99999999999')).toBeNull()
  })
})

describe('formatação', () => {
  it('mostra em reais', () => {
    expect(formatBRL(1234.5)).toBe('R$ 1.234,50')
    expect(formatBRL(-612.4)).toBe('-R$ 612,40')
    expect(moneyInput(49.9)).toBe('49,90')
  })

  it('fala o mês', () => {
    expect(monthLabel('2026-12')).toBe('dezembro de 2026')
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2027-01', -1)).toBe('2026-12')
    expect(monthBounds('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })
})

describe('resumo do mês', () => {
  it('soma entradas e saídas sem erro de centavos', () => {
    const list = [
      tx({ kind: 'entrada', amount: 1680 }),
      tx({ amount: 0.1 }),
      tx({ amount: 0.2 }),
      tx({ amount: 1067.3 }),
      // Fora do mês (pagamento de conta de dezembro feito em novembro).
      tx({ amount: 500, occurred_on: '2026-11-30' }),
    ]
    expect(summarizeMonth(list, '2026-12')).toEqual({
      income: 1680,
      expense: 1067.6,
      balance: 612.4,
    })
  })

  it('lista o mês do mais recente para o mais antigo', () => {
    const a = tx({ occurred_on: '2026-12-02' })
    const b = tx({ occurred_on: '2026-12-15' })
    const c = tx({ occurred_on: '2026-11-15' })
    expect(transactionsOfMonth([a, b, c], '2026-12').map((t) => t.id)).toEqual([b.id, a.id])
  })
})

describe('vencimentos', () => {
  it('dia 31 cai no último dia dos meses curtos', () => {
    expect(dueDateIn('2027-02', 31)).toBe('2027-02-28')
    expect(dueDateIn('2027-04', 31)).toBe('2027-04-30')
    expect(dueDateIn('2027-05', 10)).toBe('2027-05-10')
  })

  it('o primeiro vencimento é hoje ou depois', () => {
    expect(nextDueDate(23, '2026-12-23')).toBe('2026-12-23')
    expect(nextDueDate(30, '2026-12-23')).toBe('2026-12-30')
    expect(nextDueDate(5, '2026-12-23')).toBe('2027-01-05')
    expect(nextDueDate(31, '2027-01-31')).toBe('2027-01-31')
    expect(nextDueDate(30, '2027-01-31')).toBe('2027-02-28')
  })
})

describe('contas do mês', () => {
  const TODAY = '2026-12-23'

  it('marca paga, atrasada, vence hoje e a vencer', () => {
    const bills = [
      bill(),
      bill({
        id: 'b2',
        name: 'Aluguel',
        item: {
          id: 'i2',
          date: '2026-12-05',
          rrule: 'FREQ=MONTHLY;BYMONTHDAY=5',
          archived_at: null,
        },
      }),
      bill({
        id: 'b3',
        name: 'Faculdade',
        item: {
          id: 'i3',
          date: '2026-12-23',
          rrule: 'FREQ=MONTHLY;BYMONTHDAY=23',
          archived_at: null,
        },
      }),
      bill({
        id: 'b4',
        name: 'Internet',
        item: {
          id: 'i4',
          date: '2026-12-28',
          rrule: 'FREQ=MONTHLY;BYMONTHDAY=28',
          archived_at: null,
        },
      }),
    ]
    const payment = tx({ bill_id: 'b1', bill_due_on: '2026-12-20', occurred_on: '2026-12-18' })
    const result = billsOfMonth(bills, [payment], '2026-12', TODAY)
    expect(result.map((r) => [r.bill.name, r.dueOn, r.status])).toEqual([
      ['Aluguel', '2026-12-05', 'atrasada'],
      ['Celular', '2026-12-20', 'paga'],
      ['Faculdade', '2026-12-23', 'hoje'],
      ['Internet', '2026-12-28', 'a-vencer'],
    ])
    expect(result[1].payment).toBe(payment)
  })

  it('não mostra conta antes do primeiro vencimento nem com item arquivado', () => {
    const bills = [
      bill({
        item: {
          id: 'i1',
          date: '2027-01-20',
          rrule: 'FREQ=MONTHLY;BYMONTHDAY=20',
          archived_at: null,
        },
      }),
      bill({
        id: 'b2',
        item: { id: 'i2', date: '2026-01-20', rrule: 'FREQ=MONTHLY', archived_at: '2026-12-01' },
      }),
      bill({ id: 'b3', item: null }),
    ]
    expect(billsOfMonth(bills, [], '2026-12', TODAY)).toEqual([])
  })
})

describe('categorias', () => {
  it('sugere as usadas primeiro, sem repetir', () => {
    const list = categorySuggestions(['Pet', null, ' alimentação ', 'Pet'])
    expect(list.slice(0, 2)).toEqual(['Pet', 'alimentação'])
    expect(list.filter((c) => c.toLowerCase() === 'alimentação')).toHaveLength(1)
    expect(list).toContain('Transporte')
  })
})

function budget(overrides: Partial<Budget> = {}): Budget {
  return {
    id: 'o1',
    user_id: 'u',
    category: 'Alimentação',
    monthly_limit: 300,
    position: 0,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

describe('orçamento por categoria', () => {
  it('soma só as saídas do mês com a mesma categoria', () => {
    const [usage] = budgetUsage(
      [budget()],
      [
        tx({ amount: 120.1, category: 'Alimentação' }),
        // Mesma categoria escrita de outro jeito.
        tx({ amount: 80.2, category: '  alimentação ' }),
        // Não contam: entrada, outra categoria, sem categoria, outro mês.
        tx({ kind: 'entrada', amount: 500, category: 'Alimentação' }),
        tx({ amount: 40, category: 'Lazer' }),
        tx({ amount: 40, category: null }),
        tx({ amount: 99, category: 'Alimentação', occurred_on: '2026-11-30' }),
      ],
      '2026-12',
    )
    expect(usage.spent).toBe(200.3)
    expect(usage.remaining).toBe(99.7)
    expect(usage.level).toBe('ok')
    expect(budgetMeta(usage)).toBe('Ainda cabem R$ 99,70')
  })

  it('fica em alerta a partir de 80% e acima quando passa do limite', () => {
    // Em centavos: limite de R$ 300,00.
    expect(budgetLevel(23_999, 30_000)).toBe('ok')
    expect(budgetLevel(24_000, 30_000)).toBe('perto')
    expect(budgetLevel(30_000, 30_000)).toBe('perto')
    expect(budgetLevel(30_001, 30_000)).toBe('acima')
  })

  it('diz quanto passou ou que chegou ao limite', () => {
    const [over, exact] = budgetUsage(
      [budget(), budget({ id: 'o2', category: 'Lazer', monthly_limit: 50, position: 1 })],
      [tx({ amount: 345.5, category: 'Alimentação' }), tx({ amount: 50, category: 'Lazer' })],
      '2026-12',
    )
    expect(over.level).toBe('acima')
    expect(over.ratio).toBeCloseTo(1.1517, 3)
    expect(budgetMeta(over)).toBe('Passou R$ 45,50 do limite')
    expect(exact.level).toBe('perto')
    expect(budgetMeta(exact)).toBe('Chegou ao limite')
  })

  it('categoria sem gasto aparece zerada, na ordem definida', () => {
    const usage = budgetUsage(
      [
        budget({ id: 'o2', category: 'Transporte', position: 1 }),
        budget({ id: 'o1', category: 'Lazer', position: 0 }),
      ],
      [],
      '2026-12',
    )
    expect(usage.map((u) => [u.budget.category, u.spent, u.level])).toEqual([
      ['Lazer', 0, 'ok'],
      ['Transporte', 0, 'ok'],
    ])
  })
})
