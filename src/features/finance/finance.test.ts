import type {
  Budget,
  CardPurchase,
  FinancialGoal,
  RecurringBillWithItem,
  SavingsPot,
  Transaction,
} from '../../lib/db'
import {
  addMonths,
  billInstallment,
  billIsActive,
  billMeta,
  billsOfMonth,
  billTotals,
  budgetLevel,
  budgetMeta,
  budgetUsage,
  cardInstallments,
  categorySuggestions,
  categoryTotals,
  dueDateIn,
  formatBRL,
  goalMeta,
  goalProgress,
  installmentAmount,
  installmentText,
  invoiceItems,
  invoiceMonthFor,
  invoiceTotal,
  monthBounds,
  monthLabel,
  monthsUntil,
  moneyInput,
  nextDueDate,
  nextInvoiceDue,
  overdueBills,
  parseBalance,
  parseMoney,
  potBalances,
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
    account_id: null,
    is_reserve: false,
    pot_id: null,
    bill_id: null,
    bill_due_on: null,
    external_id: null,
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
    card_id: null,
    installments: null,
    last_installment: null,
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

describe('parseBalance', () => {
  it('aceita zero e negativo', () => {
    expect(parseBalance('1.250,00')).toBe(125000)
    expect(parseBalance('0')).toBe(0)
    expect(parseBalance('0,00')).toBe(0)
    expect(parseBalance('-80,5')).toBe(-8050)
    expect(parseBalance('R$ -10')).toBe(-1000)
    expect(parseBalance('')).toBeNull()
    expect(parseBalance('--5')).toBeNull()
    expect(parseBalance('abc')).toBeNull()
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
      reserved: 0,
      balance: 612.4,
    })
  })

  it('reserva não é entrada nem saída, mas sai do saldo', () => {
    const list = [
      tx({ kind: 'entrada', amount: 1000 }),
      tx({ amount: 200 }),
      tx({ amount: 300, is_reserve: true }),
      tx({ kind: 'entrada', amount: 50, is_reserve: true }),
    ]
    expect(summarizeMonth(list, '2026-12')).toEqual({
      income: 1000,
      expense: 200,
      reserved: 250,
      balance: 550,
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
        // Não contam: entrada, reserva, outra categoria, sem categoria, outro mês.
        tx({ kind: 'entrada', amount: 500, category: 'Alimentação' }),
        tx({ amount: 60, category: 'Alimentação', is_reserve: true }),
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

function goal(overrides: Partial<FinancialGoal> = {}): FinancialGoal {
  return {
    id: 'g1',
    user_id: 'u',
    name: 'Reserva',
    target_amount: 1000,
    target_date: '2027-03-31',
    starting_amount: 0,
    color: '#F0E4BD',
    position: 0,
    achieved_at: null,
    archived_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

const TODAY = '2026-12-25'

describe('metas de investimento', () => {
  it('conta os meses até a data, incluindo este e o da data', () => {
    expect(monthsUntil(TODAY, '2026-12-31')).toBe(1)
    expect(monthsUntil(TODAY, '2026-12-25')).toBe(1)
    expect(monthsUntil(TODAY, '2027-03-01')).toBe(4)
    expect(monthsUntil(TODAY, '2027-12-31')).toBe(13)
    expect(monthsUntil(TODAY, '2026-12-24')).toBe(0)
  })

  it('soma valor inicial e aportes, desconta resgates e sugere o aporte mensal', () => {
    const [p] = goalProgress(
      [goal({ starting_amount: 100.1 })],
      [
        { goal_id: 'g1', pot_id: null, kind: 'saida', amount: 200.2 },
        { goal_id: 'g1', pot_id: null, kind: 'entrada', amount: 50 },
        // De outra meta ou sem meta: não contam.
        { goal_id: 'g2', pot_id: null, kind: 'saida', amount: 999 },
        { goal_id: null, pot_id: null, kind: 'saida', amount: 999 },
      ],
      TODAY,
    )
    expect(p.saved).toBe(250.3)
    expect(p.remaining).toBe(749.7)
    expect(p.ratio).toBeCloseTo(0.2503, 4)
    expect(p.monthsLeft).toBe(4)
    // 749,70 ÷ 4 = 187,425 → arredonda para cima.
    expect(p.suggestedMonthly).toBe(187.43)
    expect(goalMeta(p)).toBe('Faltam R$ 749,70. Guarde R$ 187,43 por mês até março de 2027.')
  })

  it('meta batida não sugere aporte e a barra para em 100%', () => {
    const [p] = goalProgress(
      [goal({ starting_amount: 900 })],
      [{ goal_id: 'g1', pot_id: null, kind: 'saida', amount: 300 }],
      TODAY,
    )
    expect(p.reached).toBe(true)
    expect(p.remaining).toBe(0)
    expect(p.ratio).toBe(1)
    expect(p.suggestedMonthly).toBeNull()
    expect(goalMeta(p)).toBe('Meta alcançada. Que conquista!')
  })

  it('sem data, com prazo vencido ou no último mês', () => {
    const [noDate, late, last] = goalProgress(
      [
        goal({ id: 'a', target_date: null, position: 0 }),
        goal({ id: 'b', target_date: '2026-11-30', position: 1 }),
        goal({ id: 'c', target_date: '2026-12-31', position: 2 }),
      ],
      [],
      TODAY,
    )
    expect(noDate.suggestedMonthly).toBeNull()
    expect(goalMeta(noDate)).toBe(
      'Faltam R$ 1.000,00. Defina uma data para ver quanto guardar por mês.',
    )
    expect(late.monthsLeft).toBe(0)
    expect(late.suggestedMonthly).toBeNull()
    expect(goalMeta(late)).toBe('Faltam R$ 1.000,00 e a data já passou. Que tal escolher uma nova?')
    expect(last.suggestedMonthly).toBe(1000)
    expect(goalMeta(last)).toBe('Faltam R$ 1.000,00. Guarde R$ 1.000,00 até 31/12/2026.')
  })

  it('resgate maior que o guardado não deixa a barra negativa', () => {
    const [p] = goalProgress(
      [goal()],
      [{ goal_id: 'g1', pot_id: null, kind: 'entrada', amount: 50 }],
      TODAY,
    )
    expect(p.saved).toBe(-50)
    expect(p.ratio).toBe(0)
    expect(p.remaining).toBe(1050)
  })
})

describe('cofrinhos', () => {
  const pot = (id: string, name: string, starting_amount = 0, position = 0): SavingsPot => ({
    id,
    user_id: 'u',
    name,
    starting_amount,
    position,
    created_at: '',
    updated_at: '',
  })
  const move = (pot_id: string | null, kind: 'saida' | 'entrada', amount: number) => ({
    goal_id: null,
    pot_id,
    kind,
    amount,
  })

  it('soma o valor inicial e o guardado, desconta o retirado', () => {
    const balances = potBalances(
      [pot('p2', 'Presentes', 0, 1), pot('p1', 'Viagem', 100.1)],
      [
        move('p1', 'saida', 200.2),
        move('p1', 'entrada', 50),
        // De uma meta: não é de cofrinho nenhum.
        { goal_id: 'g1', pot_id: null, kind: 'saida', amount: 999 },
      ],
    )
    expect(balances.map((b) => [b.pot?.name, b.saved])).toEqual([
      ['Viagem', 250.3],
      ['Presentes', 0],
    ])
  })

  it('mostra o que ficou sem cofrinho só quando há valor', () => {
    expect(potBalances([], [move(null, 'saida', 80)])).toEqual([{ pot: null, saved: 80 }])
    expect(potBalances([], [move(null, 'saida', 80), move(null, 'entrada', 80)])).toEqual([])
  })
})

describe('totais por categoria', () => {
  it('junta a mesma categoria e deixa sem categoria por último', () => {
    expect(
      categoryTotals([
        tx({ amount: 500, category: null }),
        tx({ amount: 10.1, category: 'Lazer' }),
        tx({ amount: 30, category: 'Pet' }),
        tx({ amount: 10.2, category: ' lazer ' }),
      ]),
    ).toEqual([
      { category: 'Pet', total: 30, count: 1 },
      { category: 'Lazer', total: 20.3, count: 2 },
      { category: null, total: 500, count: 1 },
    ])
  })
})

describe('gastos variáveis e previsões', () => {
  const HOJE = '2026-12-10'
  const oneOff = (id: string, date: string) =>
    bill({ id, name: id, due_day: null, item: { id, date, rrule: null, archived_at: null } })
  const plan = (bill_id: string, due_on: string, planned_on: string) => ({
    id: 'p',
    user_id: 'u',
    bill_id,
    due_on,
    planned_on,
    created_at: '',
    updated_at: '',
  })

  it('aparece só no mês do vencimento e ordena pela data prevista', () => {
    const bills = [bill(), oneOff('IPTU', '2026-12-28')]
    const plans = [plan('IPTU', '2026-12-28', '2026-12-15')]
    const december = billsOfMonth(bills, [], '2026-12', HOJE, plans)
    expect(december.map((b) => b.bill.name)).toEqual(['IPTU', 'Celular'])
    expect(billMeta(december[0])).toBe('vence 28/12 · pagar em 15/12 · gasto variável')
    expect(billsOfMonth(bills, [], '2027-01', HOJE, plans).map((b) => b.bill.name)).toEqual([
      'Celular',
    ])
  })

  it('soma o que foi pago pelo valor real e o que falta pelo previsto', () => {
    const payment = tx({ amount: 52.3, bill_id: 'b1', bill_due_on: '2026-12-20' })
    const due = billsOfMonth([bill(), oneOff('IPTU', '2026-12-28')], [payment], '2026-12', HOJE)
    expect(billTotals(due)).toEqual({ paid: 52.3, open: 49.9, total: 102.2 })
  })

  it('cobra o que ficou para trás: variáveis sempre, fixas até 3 meses', () => {
    const old = bill({
      item: { id: 'i', date: '2026-01-20', rrule: 'FREQ=MONTHLY;BYMONTHDAY=20', archived_at: null },
    })
    const paid = tx({ bill_id: 'b1', bill_due_on: '2026-10-20' })
    const open = overdueBills([old, oneOff('Multa', '2026-02-01')], [paid], HOJE)
    expect(open.map((b) => b.dueOn)).toEqual(['2026-02-01', '2026-09-20', '2026-11-20'])
  })
})

describe('cartão de crédito', () => {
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
  const invoiceBill = (o: Partial<RecurringBillWithItem> = {}) =>
    bill({ id: 'f1', name: 'Fatura Roxo', amount: 0, card_id: 'k1', ...o })

  it('créditos abatem a fatura; coberta por eles, não há o que pagar', () => {
    const credit = (amount: number) => buy({ kind: 'estorno', amount })
    expect(invoiceTotal([buy(), credit(-30.5)], 'k1', '2027-01')).toBe(69.5)
    const due = (list: CardPurchase[]) =>
      billsOfMonth([invoiceBill()], [], '2027-01', '2026-12-20', [], list)
    expect(due([buy(), credit(-30.5)]).map((b) => b.amount)).toEqual([69.5])
    expect(due([buy(), credit(-120)])).toEqual([])
  })

  it('acha a fatura pelo fechamento e pelo vencimento', () => {
    // Fecha 3, vence 10: mesmo mês.
    expect(invoiceMonthFor('2026-12-02', 3, 10)).toBe('2026-12')
    expect(invoiceMonthFor('2026-12-03', 3, 10)).toBe('2027-01')
    // Fecha 28, vence 5: vence no mês seguinte ao do fechamento.
    expect(invoiceMonthFor('2026-12-27', 28, 5)).toBe('2027-01')
    expect(invoiceMonthFor('2026-12-28', 28, 5)).toBe('2027-02')
    // Fecha 31: em fevereiro, no último dia.
    expect(invoiceMonthFor('2027-02-28', 31, 10)).toBe('2027-04')
  })

  it('divide as parcelas sem perder centavos', () => {
    expect([1, 2, 3].map((n) => installmentAmount(100, 3, n))).toEqual([33.34, 33.33, 33.33])
  })

  it('soma na fatura só as parcelas do mês e do cartão', () => {
    const list = [
      buy({ installments: 3 }),
      buy({ amount: 50.5, first_invoice: '2027-02-01' }),
      buy({ card_id: 'k2', amount: 999 }),
    ]
    expect(invoiceTotal(list, 'k1', '2026-12')).toBe(0)
    expect(invoiceTotal(list, 'k1', '2027-01')).toBe(33.34)
    expect(invoiceTotal(list, 'k1', '2027-02')).toBe(83.83)
    expect(invoiceItems(list, 'k1', '2027-03').map((i) => i.number)).toEqual([3])
    expect(invoiceTotal(list, 'k1', '2027-04')).toBe(0)
  })

  it('a fatura aparece nas contas com o valor das compras; vazia, não', () => {
    const purchases = [buy()]
    const january = billsOfMonth([invoiceBill()], [], '2027-01', '2026-12-10', [], purchases)
    expect(january.map((b) => b.amount)).toEqual([100])
    expect(billsOfMonth([invoiceBill()], [], '2027-02', '2026-12-10', [], purchases)).toEqual([])
  })

  it('no orçamento conta a compra, não o pagamento da fatura', () => {
    const [usage] = budgetUsage(
      [budget({ category: 'Compras', monthly_limit: 500 })],
      [
        tx({ amount: 20, category: 'Compras' }),
        tx({ amount: 300, category: 'Compras', bill_id: 'f1', bill_due_on: '2026-12-20' }),
      ],
      '2026-12',
      [buy({ installments: 3 }), buy({ purchased_on: '2026-11-15', amount: 70, installments: 2 })],
      new Set(['f1']),
    )
    // 20 + primeira parcela de 100 + segunda de 70.
    expect(usage.spent).toBe(88.34)
  })

  it('ao mudar o vencimento, não cobra de novo a fatura já paga', () => {
    const today = '2026-12-10'
    const open = [buy({ first_invoice: '2026-12-01' })]
    const paid = [tx({ bill_id: 'f1', bill_due_on: '2026-12-20' })]
    expect(nextInvoiceDue(25, today, invoiceBill(), paid, open)).toBe('2027-01-25')
    expect(nextInvoiceDue(5, today, invoiceBill(), [], open)).toBe('2026-12-05')
    expect(nextInvoiceDue(5, today, invoiceBill(), [], [])).toBe('2027-01-05')
  })
})

describe('parcelas', () => {
  const carne = (overrides: Partial<RecurringBillWithItem> = {}) =>
    bill({
      installments: 10,
      last_installment: '2027-07-01',
      item: { id: 'i', date: '2026-12-20', rrule: null, archived_at: null },
      ...overrides,
    })

  it('conta a parcela pelo mês da última', () => {
    expect(billInstallment(carne(), '2026-12')).toEqual({ number: 3, total: 10, last: '2027-07' })
    expect(billInstallment(carne(), '2027-07')?.number).toBe(10)
    expect(billInstallment(carne(), '2027-08')).toBeNull()
    expect(billInstallment(carne(), '2026-09')).toBeNull()
    expect(billInstallment(bill(), '2026-12')).toBeNull()
  })

  it('sai da lista depois da última', () => {
    expect(billIsActive(carne(), '2027-07')).toBe(true)
    expect(billIsActive(carne(), '2027-08')).toBe(false)
    expect(billIsActive(bill(), '2040-01')).toBe(true)
  })

  it('no cartão, lista só compras parceladas em andamento ou por começar', () => {
    const buy = (id: string, over: Partial<CardPurchase>): CardPurchase => ({
      id,
      user_id: 'u',
      card_id: 'k1',
      description: id,
      category: null,
      amount: 100,
      installments: 1,
      kind: 'compra',
      purchased_on: '2026-11-01',
      first_invoice: '2027-01-01',
      last_invoice: null as never,
      created_at: '',
      updated_at: '',
      ...over,
    })
    const items = cardInstallments(
      [
        buy('longa', { amount: 100, installments: 3, first_invoice: '2027-01-01' }),
        buy('por começar', { amount: 100, installments: 3, first_invoice: '2027-02-01' }),
        buy('acabando', { amount: 100, installments: 3, first_invoice: '2026-11-01' }),
        buy('acabou', { amount: 100, installments: 2, first_invoice: '2026-11-01' }),
        buy('à vista', { amount: 100, installments: 1, first_invoice: '2027-01-01' }),
        buy('estorno', { amount: -100, installments: 3, first_invoice: '2027-01-01' }),
      ],
      '2027-01',
    )
    expect(items.map((i) => [i.purchase.id, i.number, i.amount, installmentText(i)])).toEqual([
      ['acabando', 3, 33.33, 'Última parcela (3 de 3), em janeiro de 2027'],
      ['longa', 1, 33.34, 'Parcela 1 de 3 · até março de 2027'],
      ['por começar', 0, 33.34, '3 parcelas, de fevereiro de 2027 a abril de 2027'],
    ])
  })

  it('parcela em aberto continua sendo lembrada, mesmo antiga', () => {
    const rrule = 'FREQ=MONTHLY;BYMONTHDAY=20;UNTIL=20260820'
    const item = { id: 'i', date: '2026-07-20', rrule, archived_at: null }
    const open = (b: RecurringBillWithItem) =>
      overdueBills([b], [], '2026-12-23').map((d) => billMeta(d))
    expect(open(carne({ installments: 2, last_installment: '2026-08-01', item }))).toEqual([
      'venceu 20/07 · parcela 1 de 2',
      'venceu 20/08 · parcela 2 de 2',
    ])
    expect(open(bill({ item }))).toEqual([])
  })
})
