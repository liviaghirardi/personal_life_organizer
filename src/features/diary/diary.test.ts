import {
  calendarDayLabel,
  calendarWeeks,
  dayHeading,
  type EntrySummary,
  excerpt,
  parseSearch,
  timeLabel,
} from './diary'

const entry = (over: Partial<EntrySummary>): EntrySummary => ({
  id: 'e1',
  entry_date: '2026-12-14',
  title: '',
  content_text: '',
  is_important: false,
  tags: [],
  created_at: '2026-12-14T12:00:00Z',
  ...over,
})

describe('datas', () => {
  it('escreve o dia por extenso, com o ano só quando muda', () => {
    expect(dayHeading('2026-12-14', '2026-12-27')).toBe('Segunda, 14 de dezembro')
    expect(dayHeading('2025-12-13', '2026-12-27')).toBe('Sábado, 13 de dezembro de 2025')
  })

  it('mostra a hora só de quem foi escrito no próprio dia', () => {
    const at = (h: number, m = 0) => new Date(2026, 11, 14, h, m).toISOString()
    expect(timeLabel(at(21, 43), '2026-12-14')).toBe('21h43 · noite')
    expect(timeLabel(at(0, 5), '2026-12-14')).toBe('0h05 · madrugada')
    expect(timeLabel(at(12), '2026-12-14')).toBe('12h00 · tarde')
    expect(timeLabel(at(21), '2026-12-10')).toBe('')
  })
})

describe('busca', () => {
  it('vira começo de palavras, sem acento e sem operadores', () => {
    expect(parseSearch('  Gratidão & (família) | !x:* ')).toEqual({
      kind: 'text',
      terms: 'gratidao:*&familia:*&x:*',
    })
    expect(parseSearch(" '&|! ")).toEqual({ kind: 'none' })
    expect(parseSearch('')).toEqual({ kind: 'none' })
  })

  it('# procura o marcador', () => {
    expect(parseSearch('#Família')).toEqual({ kind: 'tag', tag: 'família' })
    expect(parseSearch('#')).toEqual({ kind: 'none' })
  })
})

describe('trecho', () => {
  const plain = (parts: { text: string }[]) => parts.map((p) => p.text).join('')

  it('marca o que foi buscado, com ou sem acento', () => {
    expect(excerpt('Senti gratidão\n\nhoje', 'GRATIDAO')).toEqual([
      { text: 'Senti ', hit: false },
      { text: 'gratidão', hit: true },
      { text: ' hoje', hit: false },
    ])
  })

  it('só marca começo de palavra', () => {
    expect(excerpt('amar o mar', 'mar').filter((p) => p.hit)).toEqual([{ text: 'mar', hit: true }])
  })

  it('em texto longo, começa perto do termo e avisa os cortes', () => {
    const text = `${'antes '.repeat(60)}praia ${'depois '.repeat(60)}`
    const parts = excerpt(text, 'praia')
    expect(parts.some((p) => p.hit && p.text === 'praia')).toBe(true)
    expect(plain(parts)).toMatch(/^…antes .* depois…$/)
    expect(plain(parts).length).toBeLessThanOrEqual(142)
  })

  it('sem busca, ou sem achar o termo, mostra o começo', () => {
    expect(excerpt('Um dia bom')).toEqual([{ text: 'Um dia bom', hit: false }])
    expect(excerpt('Um dia bom', 'nada')).toEqual([{ text: 'Um dia bom', hit: false }])
    expect(excerpt('  ')).toEqual([])
  })
})

describe('calendário', () => {
  it('cobre o mês em semanas de segunda a domingo e soma os registros', () => {
    const weeks = calendarWeeks('2026-12', [entry({}), entry({ id: 'e2', is_important: true })])
    expect(weeks).toHaveLength(5)
    expect(weeks[0]![0]).toMatchObject({ date: '2026-11-30', inMonth: false })
    expect(weeks[4]![6]).toMatchObject({ date: '2027-01-03', inMonth: false })
    const day = weeks.flat().find((d) => d.date === '2026-12-14')!
    expect(day).toMatchObject({ count: 2, important: true })
    expect(calendarDayLabel(day, '2026-12-27')).toBe(
      '14 de dezembro, 2 registros, momento importante',
    )
  })
})
