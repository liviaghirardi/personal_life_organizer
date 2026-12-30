import type {
  AccountTransfer,
  BankAccount,
  CardPurchase,
  RecurringBillWithItem,
  SavingsPot,
  Transaction,
} from '../../lib/db'
import type { PreviewRow } from './csvImport'
import {
  accountIn,
  choicesFor,
  externalIdColumn,
  isOwnName,
  potChanges,
  reviewStatement,
  type StatementContext,
  type StatementRow,
  type Target,
  toInput,
  typesFor,
} from './statement'

const account = (id: string, name: string) => ({ id, name }) as BankAccount
const pot = { id: 'p1', name: 'Viagem', starting_amount: 500, created_at: '2026-12-20T15:00:00Z' }
const invoice = (id: string, name: string) =>
  ({ id, name, card_id: `c-${id}`, due_day: 18, category: null }) as RecurringBillWithItem

let seq = 0
const tx = (over: Partial<Transaction>) =>
  ({
    id: `t${++seq}`,
    kind: 'saida',
    amount: 10,
    description: 'Mercado',
    occurred_on: '2026-12-09',
    is_reserve: false,
    bill_id: null,
    bill_due_on: null,
    external_id: null,
    notes: null,
    ...over,
  }) as Transaction
const transfer = (over: Partial<AccountTransfer>) =>
  ({
    id: `x${++seq}`,
    from_account_id: 'nu',
    to_account_id: 'mp',
    from_external_id: null,
    to_external_id: null,
    amount: 270,
    occurred_on: '2026-12-09',
    ...over,
  }) as AccountTransfer

const context = (over: Partial<StatementContext> = {}): StatementContext => ({
  accountId: 'nu',
  ownName: 'Luna Exemplo da Silva',
  accounts: [account('mp', 'Mercado Pago'), account('nu', 'Nubank'), account('br', 'Bradesco')],
  pots: [pot as SavingsPot],
  bills: [invoice('fm', 'Fatura Mercado Pago'), invoice('fn', 'Fatura Nubank')],
  payments: [],
  purchases: [],
  existing: [],
  transfers: [],
  ...over,
})

type Line = [signed: number, description: string, date?: string]
const preview = (lines: Line[]): PreviewRow[] =>
  lines.map(([value, description, date = '2026-12-09'], i) => ({
    line: i + 2,
    status: 'novo',
    transaction: {
      kind: value < 0 ? 'saida' : 'entrada',
      amount: Math.abs(value),
      description,
      category: null,
      occurred_on: date,
    },
  }))
const review = (
  lines: Line[],
  ctx = context(),
  options: { ids?: (string | null)[]; changed?: [number, Target][] } = {},
) =>
  reviewStatement(
    preview(lines),
    (line) => options.ids?.[line - 2] ?? null,
    ctx,
    new Map(options.changed),
  )
const short = (r: StatementRow) => [r.status, r.target.type, r.target.choice]

const OWN = 'Transferência recebida pelo Pix - LUNA EXEMPLO DA SILVA - MERCADO PAGO IP LTDA'

describe('palpite de cada linha', () => {
  it('reconhece o nome completo da pessoa, e não o de parentes', () => {
    expect(isOwnName('Pix enviado Luna Exemplo Silva', 'Luna Exemplo da Silva')).toBe(true)
    expect(isOwnName('Pix enviado Sol Exemplo da Silva', 'Luna Exemplo da Silva')).toBe(false)
    expect(isOwnName('Pix enviado Luna Outra', 'Luna')).toBe(false)
    expect(isOwnName('Pix enviado', '')).toBe(false)
  })

  it('acha a conta pelo nome do banco, só quando não há dúvida', () => {
    const { accounts } = context()
    expect(accountIn('NU PAGAMENTOS - IP', accounts)).toBe('nu')
    expect(accountIn('NU_123_01DEZ.csv', accounts)).toBe('nu')
    expect(accountIn('MERCADO PAGO IP LTDA', accounts)).toBe('mp')
    expect(accountIn('Menu do dia', accounts)).toBe('')
    expect(accountIn('Nubank', [...accounts, account('n2', 'Nubank PJ')])).toBe('')
  })

  it('acha a coluna com o número da operação', () => {
    expect(externalIdColumn([['Data', 'Valor', 'Identificador', 'Descrição']], true)).toBe(2)
    expect(externalIdColumn([['Data', 'ID da operação']], true)).toBe(1)
    expect(externalIdColumn([['Data', 'Idade']], true)).toBeNull()
    expect(externalIdColumn([['Data', 'Identificador']], false)).toBeNull()
  })

  it('separa transferência própria, fatura, cofrinho e gasto comum', () => {
    const rows = review([
      [270, OWN],
      [-80, 'Transferência enviada pelo Pix - Luna Exemplo da Silva'],
      [-300, 'Pagamento de fatura'],
      [-50, 'Dinheiro reservado Viagem'],
      [20, 'Dinheiro retirado Básicos'],
      [-40, 'Aplicação RDB'],
      [-30, 'Pix enviado Sol Exemplo da Silva'],
      [0.04, 'Rendimentos'],
    ])
    expect(rows.map(short)).toEqual([
      ['novo', 'transferencia', 'mp'],
      ['pendente', 'transferencia', ''],
      ['novo', 'fatura', 'fn|2026-12-18'],
      ['novo', 'reserva', 'p1'],
      ['novo', 'reserva', 'novo:Básicos'],
      ['novo', 'reserva', ''],
      ['novo', 'lancamento', ''],
      ['novo', 'lancamento', ''],
    ])
    expect(toInput(rows[7], context()).category).toBe('Rendimentos')
    expect(rows[1].problem).toBe('Escolha a outra conta')
  })

  it('prefere a fatura com o mesmo valor', () => {
    const purchases = [
      { card_id: 'c-fm', amount: 300, installments: 1, first_invoice: '2027-01-01' },
    ] as CardPurchase[]
    const [row] = review([[-300, 'Pagamento de fatura']], context({ purchases }))
    expect(row.target.choice).toBe('fm|2027-01-18')
    expect(choicesFor(row, context({ purchases })).map((o) => o.label)).toContain(
      'Fatura Mercado Pago · janeiro de 2027 · R$ 300,00',
    )
  })

  it('só oferece o que dá para registrar', () => {
    const [entrada, saida] = preview([
      [1, 'a'],
      [-1, 'a'],
    ]).map((r) => r.transaction!)
    expect(typesFor(entrada, context())).toEqual(['lancamento', 'reserva', 'transferencia'])
    expect(typesFor(saida, context({ accounts: [], bills: [] }))).toEqual(['lancamento', 'reserva'])
    const [row] = review([[270, OWN]], context({ accounts: [], accountId: '' }))
    expect(short(row)).toEqual(['novo', 'lancamento', ''])
    expect(review([[270, OWN]], context({ accountId: '' }))[0].problem).toBe(
      'Escolha a conta deste extrato',
    )
  })
})

describe('o que já está registrado', () => {
  it('reconhece pelo número, mesmo com outra data ou descrição', () => {
    const existing = [
      tx({ external_id: 'op1', description: 'Feira', occurred_on: '2026-12-05' }),
      tx({ external_id: 'op9' }),
    ]
    const rows = review(
      [
        [-10, 'Mercado'],
        [-10, 'Mercado'],
      ],
      context({ existing }),
      { ids: ['op1', 'op2'] },
    )
    // O segundo se parece com um registrado, mas é outra operação.
    expect(rows.map((r) => r.status)).toEqual(['duplicado', 'novo'])
  })

  it('o número repetido num estorno não esconde o estorno', () => {
    const existing = [tx({ external_id: 'op1' })]
    const [row] = review([[10, 'Mercado']], context({ existing }), { ids: ['op1'] })
    expect(row.status).toBe('novo')
  })

  it('corrige o que entrou como gasto ou receita comum, sem perder as observações', () => {
    const ctx = context({
      existing: [
        tx({ amount: 300, description: 'Pagamento de fatura', notes: 'dezembro' }),
        tx({ amount: 270, kind: 'entrada', description: OWN }),
      ],
    })
    const rows = review(
      [
        [-300, 'Pagamento de fatura'],
        [270, OWN],
      ],
      ctx,
    )
    expect(rows.map((r) => [r.status, r.insert, r.replaces?.description])).toEqual([
      ['corrigir', true, 'Pagamento de fatura'],
      ['corrigir', true, OWN],
    ])
    expect(toInput(rows[0], ctx)).toMatchObject({
      type: 'fatura',
      bill_id: 'fn',
      bill_due_on: '2026-12-18',
      category: 'Cartão de crédito',
      notes: 'dezembro',
    })
    expect(toInput(rows[1], ctx)).toMatchObject({ type: 'transferencia', other_account_id: 'mp' })
  })

  it('a transferência vista pelo outro extrato não entra duas vezes', () => {
    const lines: Line[] = [[-270, 'Pix enviado Luna Exemplo da Silva', '2026-12-10']]
    // Registrada pelo extrato do outro banco: mp → nu.
    const transfers = [transfer({ from_account_id: 'mp', to_account_id: 'nu' })]
    const ctx = context({ accountId: 'mp', transfers })
    expect(review(lines, ctx)[0].status).toBe('duplicado')
    // Se a saída comum também ficou registrada, ela sai.
    const existing = [tx({ amount: 270, description: lines[0][1], occurred_on: '2026-12-10' })]
    expect(review(lines, { ...ctx, existing })[0]).toMatchObject({
      status: 'corrigir',
      insert: false,
    })
    // Sentido contrário é outra transferência.
    expect(review([[270, 'Pix recebido Luna Exemplo da Silva']], ctx)[0].status).toBe('pendente')
  })

  it('cada registro cobre uma linha só', () => {
    const existing = [tx({ is_reserve: true, amount: 50, description: 'Guardei' })]
    const rows = review(
      [
        [-50, 'Dinheiro reservado Viagem'],
        [-50, 'Dinheiro reservado Viagem'],
      ],
      context({ existing }),
    )
    expect(rows.map((r) => r.status)).toEqual(['duplicado', 'novo'])
  })

  it('reconhece a fatura e a conta já pagas à mão', () => {
    const existing = [
      tx({ amount: 300, bill_id: 'fm', bill_due_on: '2026-12-18', occurred_on: '2026-12-11' }),
      tx({ amount: 90, bill_id: 'luz', bill_due_on: '2026-12-10', description: 'Luz' }),
    ]
    const ctx = context({ existing, payments: existing })
    const rows = review(
      [
        [-300, 'Pagamento de fatura'],
        [-90, 'Pagamento CIA DE ENERGIA'],
      ],
      ctx,
    )
    expect(rows.map((r) => r.status)).toEqual(['duplicado', 'duplicado'])
    expect(rows[1].note).toBe('Igual ao pagamento de Luz')
  })

  it('não paga a mesma fatura duas vezes', () => {
    const rows = review([
      [-300, 'Pagamento de fatura'],
      [-200, 'Pagamento de fatura'],
    ])
    expect(rows.map((r) => r.status)).toEqual(['novo', 'pendente'])
    expect(rows[1].problem).toMatch(/já tem um pagamento/)
  })

  it('respeita o que a pessoa escolheu', () => {
    const outside: Target = { type: 'transferencia', choice: 'fora' }
    const ctx = context({ existing: [tx({ external_id: 'op2' })] })
    const rows = review(
      [
        [-80, 'Pix enviado Sol'],
        [-10, 'Mercado'],
        [-10, 'Mercado'],
      ],
      ctx,
      {
        ids: ['op1', 'op2', 'op3'],
        changed: [
          [2, outside],
          [3, outside],
        ],
      },
    )
    expect(rows.map(short)).toEqual([
      ['novo', 'transferencia', 'fora'],
      ['corrigir', 'transferencia', 'fora'],
      ['novo', 'lancamento', ''],
    ])
    expect(toInput(rows[0], ctx).other_account_id).toBeNull()
    // Sem mudar nada agora, vale a escolha feita quando foi importado.
    const again = context({
      existing: [tx({ external_id: 'op1', amount: 300, description: 'Pagamento de fatura' })],
    })
    expect(short(review([[-300, 'Pagamento de fatura']], again, { ids: ['op1'] })[0])).toEqual([
      'duplicado',
      'lancamento',
      '',
    ])
  })
})

describe('saldo dos cofrinhos', () => {
  it('o que veio antes do cofrinho não muda o saldo; o que veio depois muda', () => {
    const ctx = context()
    const rows = review(
      [
        [-50, 'Dinheiro reservado Viagem', '2026-12-10'],
        [30, 'Dinheiro retirado Viagem', '2026-12-21'],
        [55, 'Dinheiro retirado Básicos', '2026-12-10'],
        [-10, 'Aplicação RDB', '2026-12-10'],
      ],
      ctx,
    )
    expect(rows.map((r) => toInput(r, ctx).settled)).toEqual([true, false, false, false])
    expect(potChanges(rows, ctx, [{ pot: pot as SavingsPot, saved: 500 }])).toEqual([
      { name: 'Viagem', before: 500, after: 470 },
      { name: 'Básicos', before: null, after: 0 },
      { name: 'Sem cofrinho', before: 0, after: 10 },
    ])
  })
})
