import { type PdfText, PDF_HEADER, readStatementPages } from './statementTable'

const at = (x: number, y: number, str: string): PdfText => ({ x, y, str })

const cover = (initial: string, final: string) => [
  at(41, 700, 'EXTRATO DE CONTA'),
  at(41, 680, 'Luna Exemplo da Silva'),
  at(41, 640, 'Saldo inicial:'),
  at(120, 640.6, initial),
  at(300, 640, 'Saldo final:'),
  at(380, 640.6, final),
]
const header = (y = 584) => [
  at(41, y, 'Data'),
  at(89, y, 'Descrição'),
  at(197, y, 'ID da operação'),
  at(312, y, 'Valor'),
  at(384, y, 'Saldo'),
]
const row = (y: number, date: string, id: string, value: string, balance: string) => [
  at(41, y, date),
  at(197, y, id),
  at(300, y, value),
  at(376, y, balance),
]

describe('extrato em PDF', () => {
  it('monta a tabela, com descrições de várias linhas e cortadas pela página', () => {
    const { rows, holder } = readStatementPages([
      [
        ...cover('R$ 100,00', 'R$ 1.045,50'),
        ...header(),
        ...row(550, '01-12-2026', '111111111111', 'R$ -28,00', 'R$ 72,00'),
        at(89, 562, 'Pagamento com Pix'),
        at(89, 550, 'LOJA SOL COMERCIO'),
        at(89, 538, 'DE ROUPAS'),
        ...row(514, '02-12-2026', '222222222222', 'R$ 1.000,00', 'R$ 1.072,00'),
        at(89, 514, 'Rendimentos'),
        // Começa aqui, termina na outra página.
        at(89, 110, 'Pagamento com Pix'),
        at(89, 98, 'PADARIA'),
        at(32, 40, 'Você tem alguma dúvida? Fale com a gente'),
        at(398, 13, '1/2'),
      ],
      [
        ...header(),
        ...row(559, '03-12-2026', '333333333333', 'R$ -26,50', 'R$ 1.045,50'),
        at(89, 558, 'LUA'),
      ],
    ])
    expect(holder).toBe('Luna Exemplo da Silva')
    expect(rows).toEqual([
      PDF_HEADER,
      [
        '01-12-2026',
        'Pagamento com Pix LOJA SOL COMERCIO DE ROUPAS',
        '111111111111',
        'R$ -28,00',
        'R$ 72,00',
      ],
      ['02-12-2026', 'Rendimentos', '222222222222', 'R$ 1.000,00', 'R$ 1.072,00'],
      ['03-12-2026', 'Pagamento com Pix PADARIA LUA', '333333333333', 'R$ -26,50', 'R$ 1.045,50'],
    ])
  })

  it('continua no movimento anterior quando a sobra está no alto da página', () => {
    const { rows } = readStatementPages([
      [
        ...cover('R$ 10,00', 'R$ 5,00'),
        ...header(),
        ...row(100, '01-12-2026', '111111111111', 'R$ -2,00', 'R$ 8,00'),
        at(89, 101, 'Pagamento'),
      ],
      [
        ...header(),
        at(89, 570, 'CAFÉ LUA'),
        ...row(530, '02-12-2026', '222222222222', 'R$ -3,00', 'R$ 5,00'),
        at(89, 530, 'Uber'),
      ],
    ])
    expect(rows.slice(1).map((r) => r[1])).toEqual(['Pagamento CAFÉ LUA', 'Uber'])
  })

  it('não lê nada quando os saldos não fecham', () => {
    const page = (final: string, balance: string) => [
      ...cover('R$ 10,00', final),
      ...header(),
      ...row(550, '01-12-2026', '111111111111', 'R$ -2,00', balance),
      at(89, 550, 'Café'),
    ]
    expect(() => readStatementPages([page('R$ 9,00', 'R$ 8,00')])).toThrow(/não bateu/)
    expect(() => readStatementPages([page('R$ 9,00', 'R$ 9,00')])).toThrow(/não bateu/)
  })

  it('explica quando o PDF é de outro banco ou não tem movimento', () => {
    expect(() => readStatementPages([[at(10, 10, 'Outro banco')]])).toThrow(
      /só lemos o PDF do extrato do Mercado Pago/,
    )
    expect(() => readStatementPages([])).toThrow(/Mercado Pago/)
    expect(() => readStatementPages([[...cover('R$ 1,00', 'R$ 1,00'), ...header()]])).toThrow(
      /nenhum movimento/,
    )
  })
})
