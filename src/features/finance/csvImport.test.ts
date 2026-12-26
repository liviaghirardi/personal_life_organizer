import {
  buildPreview,
  dateRange,
  decodeCsv,
  detectDelimiter,
  guessColumns,
  hasHeader,
  parseCsv,
  parseCsvDate,
  parseSignedCents,
} from './csvImport'

describe('ler o CSV', () => {
  it('separa por ponto e vírgula, vírgula ou tab', () => {
    expect(detectDelimiter('Data;Descrição;Valor\n05/12/2026;Mercado;-10,00')).toBe(';')
    expect(detectDelimiter('date,title,amount\n2026-12-05,Mercado,10.00')).toBe(',')
    expect(detectDelimiter('a\tb\tc\n1\t2\t3')).toBe('\t')
  })

  it('respeita aspas, aspas dentro do campo e quebra de linha no campo', () => {
    const text =
      'Data;Descrição;Valor\r\n05/12/2026;"Padaria; café ""bom""";"-1.234,56"\r\n\r\n06/12/2026;"Linha\ndupla";10\n'
    expect(parseCsv(text)).toEqual([
      ['Data', 'Descrição', 'Valor'],
      ['05/12/2026', 'Padaria; café "bom"', '-1.234,56'],
      ['06/12/2026', 'Linha\ndupla', '10'],
    ])
  })

  it('lê UTF-8 com BOM e cai para Latin-1 quando não é UTF-8', () => {
    const utf8 = new TextEncoder().encode('\uFEFFDescrição')
    expect(decodeCsv(utf8.buffer as ArrayBuffer)).toBe('Descrição')
    // "Descrição" em Windows-1252: ç = 0xE7, ã = 0xE3.
    const latin1 = new Uint8Array([68, 101, 115, 99, 114, 105, 0xe7, 0xe3, 111])
    expect(decodeCsv(latin1.buffer)).toBe('Descrição')
  })
})

describe('valores e datas do extrato', () => {
  it('entende datas brasileiras e ISO, e recusa datas que não existem', () => {
    expect(parseCsvDate('05/12/2026')).toBe('2026-12-05')
    expect(parseCsvDate('5/1/26')).toBe('2026-01-05')
    expect(parseCsvDate('05-12-2026')).toBe('2026-12-05')
    expect(parseCsvDate('2026-12-05')).toBe('2026-12-05')
    expect(parseCsvDate('2026-12-05T10:00:00')).toBe('2026-12-05')
    expect(parseCsvDate('31/04/2026')).toBeNull()
    expect(parseCsvDate('Mercado')).toBeNull()
  })

  it('entende valores com sinal nos formatos dos bancos', () => {
    expect(parseSignedCents('-1.234,56')).toBe(-123456)
    expect(parseSignedCents('R$ 49,90')).toBe(4990)
    expect(parseSignedCents('1,234.56')).toBe(123456)
    expect(parseSignedCents('-12.5')).toBe(-1250)
    expect(parseSignedCents('(10,00)')).toBe(-1000)
    expect(parseSignedCents('10,00 D')).toBe(-1000)
    expect(parseSignedCents('10,00 C')).toBe(1000)
    expect(parseSignedCents('10,00-')).toBe(-1000)
    expect(parseSignedCents('1.000')).toBe(100000)
    expect(parseSignedCents('+300')).toBe(30000)
    expect(parseSignedCents('abc')).toBeNull()
    expect(parseSignedCents('1,2,3')).toBeNull()
    expect(parseSignedCents('')).toBeNull()
  })
})

describe('colunas', () => {
  it('reconhece o cabeçalho pelos nomes, com ou sem acento', () => {
    const rows = parseCsv(
      'Data;Lançamento;Categoria;Valor;Saldo\n05/12/2026;Mercado;Casa;-10,00;90,00',
    )
    expect(hasHeader(rows)).toBe(true)
    expect(guessColumns(rows, true)).toEqual({ date: 0, description: 1, amount: 3, category: 2 })
  })

  it('formato do Nubank: data, valor, identificador e descrição', () => {
    const rows = parseCsv(
      'Data,Valor,Identificador,Descrição\n05/12/2026,-25.90,abc-123,Compra no débito - Padaria',
    )
    expect(guessColumns(rows, true)).toEqual({
      date: 0,
      description: 3,
      amount: 1,
      category: null,
    })
  })

  it('sem cabeçalho, adivinha pelo conteúdo', () => {
    const rows = parseCsv('05/12/2026;Supermercado Pão;-120,50\n06/12/2026;Salário;3.000,00')
    expect(hasHeader(rows)).toBe(false)
    expect(guessColumns(rows, false)).toEqual({
      date: 0,
      description: 1,
      amount: 2,
      category: null,
    })
  })
})

describe('prévia', () => {
  const rows = parseCsv(
    [
      'Data;Descrição;Valor',
      '05/12/2026;Mercado;-120,50',
      '05/12/2026;Salário;3.000,00',
      '06/12/2026;Café;-8,00',
      '06/12/2026;Café;-8,00',
      '07/12/2026;Sem valor;',
      '32/12/2026;Data ruim;-1,00',
      '08/12/2026;;-5,00',
    ].join('\n'),
  )
  const map = { date: 0, description: 1, amount: 2, category: null }

  it('negativo vira saída e positivo, entrada; marca as linhas com problema', () => {
    const preview = buildPreview(rows, true, map, [])
    expect(preview.map((r) => [r.line, r.status, r.problem])).toEqual([
      [2, 'novo', undefined],
      [3, 'novo', undefined],
      [4, 'novo', undefined],
      [5, 'novo', undefined],
      [6, 'invalido', 'Valor não reconhecido'],
      [7, 'invalido', 'Data não reconhecida'],
      [8, 'invalido', 'Sem descrição'],
    ])
    expect(preview[0].transaction).toEqual({
      kind: 'saida',
      amount: 120.5,
      description: 'Mercado',
      category: null,
      occurred_on: '2026-12-05',
    })
    expect(preview[1].transaction?.kind).toBe('entrada')
  })

  it('ignora o que já está registrado, um para um', () => {
    const preview = buildPreview(rows, true, map, [
      // Mesmo lançamento escrito com outra caixa e espaços.
      { occurred_on: '2026-12-05', amount: 120.5, kind: 'saida', description: '  MERCADO ' },
      // Só um dos dois cafés já está registrado.
      { occurred_on: '2026-12-06', amount: 8, kind: 'saida', description: 'Café' },
      // Mesmo valor, mas entrada: não é o mesmo.
      { occurred_on: '2026-12-05', amount: 3000, kind: 'saida', description: 'Salário' },
    ])
    expect(preview.slice(0, 4).map((r) => r.status)).toEqual([
      'duplicado',
      'novo',
      'duplicado',
      'novo',
    ])
  })

  it('inverte o sinal quando os gastos vêm positivos', () => {
    const [first] = buildPreview(rows, true, map, [], { invertSign: true })
    expect(first.transaction?.kind).toBe('entrada')
  })

  it('período do arquivo, para conferir o que já existe', () => {
    expect(dateRange(rows, true, map)).toEqual({ from: '2026-12-05', to: '2026-12-08' })
    expect(dateRange(rows, true, { ...map, date: 1 })).toBeNull()
  })
})
