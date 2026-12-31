import type { CardPurchase } from '../../lib/db'
import {
  buildInvoicePreview,
  fileTotal,
  guessInvoiceMonth,
  type ImportCard,
  type ImportRow,
  readInvoice,
  suggestCategory,
} from './cardImport'
import { guessColumns, hasHeader, parseCsv } from './csvImport'

const card: ImportCard = {
  id: 'k1',
  user_id: 'u',
  name: 'Roxo',
  closing_day: 9,
  credit_limit: null,
  cashback_balance: 0,
  dueDay: 18,
  created_at: '',
  updated_at: '',
}

let seq = 0
const bought = (o: Partial<CardPurchase>): CardPurchase => ({
  id: `c${++seq}`,
  user_id: 'u',
  card_id: 'k1',
  kind: 'compra',
  description: 'Fone',
  category: null,
  amount: 100,
  installments: 1,
  purchased_on: '2026-12-01',
  first_invoice: '2026-12-01',
  last_invoice: '2026-12-01',
  created_at: '',
  updated_at: '',
  ...o,
})

function preview(csv: string, history: CardPurchase[] = [], month?: string) {
  const rows = parseCsv(csv)
  const header = hasHeader(rows)
  const lines = readInvoice(rows, header, guessColumns(rows, header))
  return buildInvoicePreview(lines, card, month ?? guessInvoiceMonth(lines, card)!, history)
}
const good = (r: ImportRow) => {
  if (r.status === 'invalido') throw new Error(r.problem)
  return r
}

const SIMPLE = `date,title,amount
2026-12-04,Padaria Lua,"12,50"
2026-12-04,Padaria Lua,"12,50"
2026-11-20,Loja Sol - NuPay - Parcela 1/3,"90,00"
2026-11-20,Estorno de Loja Sol - NuPay,"- 90,00"
2026-11-15,Uber - NuPay,"20,00"
2026-11-14,Livraria Mar - Parcela 2/3,"30,00"`

const COMPLETE = `tipo;data;descrição;valor (BRL);parcela;observação
Compra;2026-12-02;UBER;15.00;;
Compra;2026-10-13;Loja Azul;46.85;2/4;Valor total original: 187.41
Crédito aplicado antes do fechamento;2026-11-11;Pagamento antecipado aplicado;-10.00;;
Pagamento da fatura após fechamento;2026-12-15;Pagamento aplicado à fatura;-51.85;;`

describe('importar a fatura do cartão', () => {
  it('lê a fatura simples: parcelas no título, estorno e valores entre aspas', () => {
    const rows = preview(SIMPLE).map(good)
    expect(rows.map((r) => r.status)).toEqual([
      'novo',
      'novo',
      'anulado',
      'anulado',
      'novo',
      'novo',
    ])
    expect(rows[0].purchase).toEqual({
      kind: 'compra',
      description: 'Padaria Lua',
      category: 'Alimentação',
      amount: 12.5,
      installments: 1,
      purchased_on: '2026-12-04',
      first_invoice: '2026-12-01',
    })
    expect(rows[3].purchase).toMatchObject({ kind: 'estorno', amount: -90, installments: 1 })
    expect(rows[4].purchase).toMatchObject({ description: 'Uber', category: 'Transporte' })
    // A parcela vem com o dia da cobrança: a compra foi um mês antes.
    expect(rows[5].purchase).toMatchObject({
      description: 'Livraria Mar',
      amount: 90,
      installments: 3,
      purchased_on: '2026-10-14',
      first_invoice: '2026-11-01',
    })
    expect(fileTotal(rows)).toBe(75)
  })

  it('lê a fatura completa: colunas de tipo, parcela e valor original', () => {
    const rows = preview(COMPLETE).map(good)
    expect(rows.map((r) => [r.status, r.purchase.kind])).toEqual([
      ['novo', 'compra'],
      ['novo', 'compra'],
      ['novo', 'credito'],
      ['pagamento', 'credito'],
    ])
    expect(rows[1].purchase).toMatchObject({
      amount: 187.41,
      installments: 4,
      purchased_on: '2026-10-13',
      first_invoice: '2026-11-01',
    })
    expect(fileTotal(rows)).toBe(51.85)
  })

  it('entende arquivos em que as compras vêm negativas', () => {
    const rows = preview(
      'Data;Descrição;Valor\n01/12/2026;Loja;-10,00\n02/12/2026;Café;-5,00\n03/12/2026;Cashback;2,00',
    ).map(good)
    expect(rows.map((r) => [r.purchase.kind, r.purchase.amount])).toEqual([
      ['compra', 10],
      ['compra', 5],
      ['cashback', -2],
    ])
  })

  it('aponta as linhas que não deu para ler', () => {
    const rows = preview('Data;Descrição;Valor\n01/12/2026;Loja;10,00\nxx;Ruim;1\n01/12/2026;Nada;')
    expect(rows.slice(1)).toEqual([
      { line: 3, status: 'invalido', problem: 'Data não reconhecida' },
      { line: 4, status: 'invalido', problem: 'Valor não reconhecido' },
    ])
  })

  it('cada registro responde por uma linha só', () => {
    const cafe = bought({ description: 'Café da manhã', amount: 12.5, purchased_on: '2026-12-04' })
    const outroCartao = { ...cafe, id: 'x', card_id: 'k2' }
    const rows = preview(SIMPLE, [cafe, outroCartao]).map(good)
    expect(rows[0]).toMatchObject({ status: 'registrado', existing: cafe })
    expect(rows[1].status).toBe('novo')
  })

  it('prefere o mesmo dia a um dia vizinho', () => {
    const rows = preview('Data;Descrição;Valor\n02/12/2026;Ônibus;5,00\n01/12/2026;Ônibus;5,00', [
      bought({ amount: 5, purchased_on: '2026-12-01' }),
    ]).map(good)
    expect(rows.map((r) => r.status)).toEqual(['novo', 'registrado'])
  })

  it('reconhece a compra parcelada com outro nome e centavos diferentes', () => {
    const loja = bought({
      description: 'Bicicleta',
      amount: 187.4,
      installments: 4,
      first_invoice: '2026-11-01',
    })
    expect(good(preview(COMPLETE, [loja])[1])).toMatchObject({ status: 'registrado' })
  })

  it('a compra parcelada entra no lugar das parcelas avulsas', () => {
    const avulsa = bought({
      description: 'Bicicleta 3/4',
      category: 'Lazer',
      amount: 46.85,
      purchased_on: '2026-12-11',
      first_invoice: '2027-01-01',
    })
    const outroMes = { ...avulsa, id: 'y', first_invoice: '2027-02-01' }
    expect(good(preview(COMPLETE, [avulsa, outroMes])[1])).toMatchObject({
      status: 'novo',
      replaces: [avulsa],
      purchase: { description: 'Bicicleta', category: 'Lazer', installments: 4 },
    })
  })

  describe('parcelas quitadas na mesma fatura', () => {
    const file = (...parts: [string, string][]) =>
      `tipo;data;descrição;valor (BRL);parcela;observação\nCompra;2026-12-02;UBER;15,00;;\n${parts
        .map(([part, value]) => `Compra;2026-10-13;Loja Azul;${value};${part};`)
        .join('\n')}`
    const all = file(['1/4', '25,03'], ['2/4', '25,00'], ['3/4', '25,00'], ['4/4', '25,00'])
    const rest = file(['3/4', '25,00'], ['4/4', '25,00'])
    /** O registro que fica depois de confirmar as linhas marcadas. */
    const saved = (rows: ImportRow[]) =>
      rows
        .map(good)
        .filter((r) => r.status === 'novo' && r.place === 'loja azul')
        .flatMap((r) => [r.purchase, ...(r.shortened ? [r.shortened] : [])])
        .map((p) => bought(p))

    it('viram uma compra só, com o valor somado', () => {
      const rows = preview(all).map(good)
      expect(rows).toHaveLength(2)
      expect(rows[1]).toMatchObject({ settled: { from: 1, to: 4 }, replaces: [], shortened: null })
      expect(rows[1].purchase).toMatchObject({
        description: 'Loja Azul',
        amount: 100.03,
        installments: 1,
        purchased_on: '2026-10-13',
        first_invoice: '2026-12-01',
      })
      expect(fileTotal(rows)).toBe(115.03)
      expect(good(preview(all, saved(rows))[1]).status).toBe('registrado')
    })

    it('entram no lugar das compras repetidas', () => {
      const repeated = ['2026-12-01', '2026-11-01', '2026-10-01', '2026-09-01'].map(
        (first_invoice, i) =>
          bought({
            description: 'Loja Azul',
            category: 'Casa',
            amount: i === 0 ? 100.12 : 100,
            installments: 4,
            first_invoice,
          }),
      )
      const outra = bought({ amount: 300, installments: 4, first_invoice: '2026-12-01' })
      const row = good(preview(all, [...repeated, outra])[1])
      expect(row.replaces).toEqual(repeated)
      expect(row.purchase).toMatchObject({ amount: 100.03, installments: 1, category: 'Casa' })
    })

    it('as parcelas de antes continuam nas faturas delas', () => {
      const loja = bought({
        description: 'Bicicleta',
        amount: 100.03,
        installments: 4,
        purchased_on: '2026-10-13',
        first_invoice: '2026-10-01',
      })
      const row = good(preview(rest, [loja])[1])
      expect(row.replaces).toEqual([loja])
      expect(row.purchase).toMatchObject({
        description: 'Bicicleta (parcelas 3 a 4)',
        amount: 50,
        installments: 1,
        first_invoice: '2026-12-01',
      })
      expect(row.shortened).toMatchObject({
        description: 'Bicicleta',
        amount: 50.03,
        installments: 2,
        first_invoice: '2026-10-01',
      })
      expect(good(preview(rest, saved([row]))[1]).status).toBe('registrado')
    })

    it('funciona também quando a fatura anterior é importada depois', () => {
      const history = saved(preview(rest))
      const earlier = preview(file(['1/4', '25,03']), history, '2026-10')
      expect(good(earlier[1])).toMatchObject({
        status: 'novo',
        purchase: { amount: 50.06, installments: 2, first_invoice: '2026-10-01' },
      })
      history.push(...saved(earlier))
      expect(good(preview(file(['2/4', '25,00']), history, '2026-11')[1]).status).toBe('registrado')
      expect(good(preview(rest, history)[1]).status).toBe('registrado')
    })

    it('duas compras iguais, na mesma parcela, continuam sendo duas', () => {
      const rows = preview(file(['1/4', '25,00'], ['1/4', '25,00'])).map(good)
      expect(rows.slice(1).map((r) => r.purchase.installments)).toEqual([4, 4])
    })
  })

  it('os centavos a mais da primeira parcela não criam outra compra', () => {
    const line = (part: string, value: string) =>
      `tipo;data;descrição;valor (BRL);parcela;observação\nCompra;2026-10-13;Loja Azul;${value};${part};`
    const later = good(preview(line('3/4', '25,00'), [], '2026-12')[0])
    const registered = bought(later.purchase)
    const parecida = bought({ ...later.purchase, amount: 100.08 })
    expect(good(preview(line('1/4', '25,03'), [registered], '2026-10')[0])).toMatchObject({
      status: 'registrado',
    })
    expect(good(preview(line('3/4', '25,00'), [parecida, registered], '2026-12')[0]).existing).toBe(
      registered,
    )
    expect(good(preview(line('1/4', '25,04'), [registered], '2026-10')[0]).status).toBe('novo')
  })

  it('trocar o mês muda a primeira fatura', () => {
    const row = good(preview(COMPLETE, [], '2027-01')[1])
    expect(row.purchase.first_invoice).toBe('2026-12-01')
  })

  it('sugere a categoria já usada no lugar antes do palpite pelo nome', () => {
    expect(suggestCategory('uber', [bought({ description: 'UBER', category: 'Trabalho' })])).toBe(
      'Trabalho',
    )
    expect(suggestCategory('uber', [])).toBe('Transporte')
    expect(suggestCategory('lugar novo', [])).toBeNull()
  })
})
