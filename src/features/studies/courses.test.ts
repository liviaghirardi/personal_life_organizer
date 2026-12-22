import {
  belowMessage,
  courseAverage,
  formatScore,
  lastEditLabel,
  pagesLabel,
  neededScore,
  parseScore,
  parseWeight,
  situation,
  suggestCode,
  validateCourse,
  type CourseDraft,
} from './courses'

const g = (score: number | null, weight = 1) => ({ score, weight })

describe('courseAverage', () => {
  it('faz a média ponderada só com as notas que já saíram', () => {
    // (8×2 + 5×1) ÷ 3 = 7
    expect(courseAverage([g(8, 2), g(5, 1), g(null, 3)])).toEqual({
      average: 7,
      final: false,
      pendingWeight: 3,
    })
  })

  it('fecha a média quando todas as notas saíram', () => {
    expect(courseAverage([g(6), g(7)])).toEqual({ average: 6.5, final: true, pendingWeight: 0 })
  })

  it('sem notas, não há média', () => {
    expect(courseAverage([])).toEqual({ average: null, final: false, pendingWeight: 0 })
    expect(courseAverage([g(null)]).average).toBeNull()
  })

  it('arredonda para 2 casas', () => {
    // (7 + 8 + 8) ÷ 3 = 7,666…
    expect(courseAverage([g(7), g(8), g(8)]).average).toBe(7.67)
  })
})

describe('neededScore', () => {
  it('diz quanto falta tirar no que ainda não tem nota', () => {
    // Média 6 com pesos 1 e 1: tirou 4, precisa de 8.
    expect(neededScore([g(4), g(null)], 6)).toBe(8)
    // P1 (peso 2) = 5, P2 (peso 3) pendente: (6×5 − 10) ÷ 3 = 6,67
    expect(neededScore([g(5, 2), g(null, 3)], 6)).toBe(6.67)
  })

  it('não fica negativo quando a média já está garantida', () => {
    expect(neededScore([g(10, 3), g(null, 1)], 6)).toBe(0)
  })

  it('pode passar de 10 quando não dá mais', () => {
    expect(neededScore([g(0, 3), g(null, 1)], 6)).toBe(24)
  })

  it('sem avaliação pendente, não há o que calcular', () => {
    expect(neededScore([g(5)], 6)).toBeNull()
  })
})

describe('situation', () => {
  it.each([
    [[], 'sem-notas'],
    [[g(null)], 'sem-notas'],
    [[g(7), g(null)], 'no-caminho'],
    [[g(6), g(null)], 'no-caminho'],
    [[g(4), g(null)], 'atencao'],
    [[g(6), g(6)], 'aprovada'],
    [[g(5), g(6.9)], 'reprovada'],
  ] as const)('%j → %s', (grades, expected) => {
    expect(situation([...grades], 6)).toBe(expected)
  })

  it('usa a média mínima da disciplina', () => {
    expect(situation([g(6.5)], 7)).toBe('reprovada')
    expect(situation([g(6.5)], 5)).toBe('aprovada')
  })
})

describe('belowMessage', () => {
  it('mostra quanto falta quando ainda dá', () => {
    expect(belowMessage([g(4), g(null)], 6)).toBe(
      'Sua média está abaixo de 6,0. Tirando 8,0 em média no que falta, você fecha com 6,0.',
    )
  })

  it('avisa quando o que falta não basta', () => {
    expect(belowMessage([g(0, 3), g(null, 1)], 6)).toMatch(/não bastam/)
  })

  it('fala da recuperação quando a média final ficou abaixo', () => {
    expect(belowMessage([g(4), g(5)], 6)).toMatch(/média final ficou abaixo de 6,0/)
  })

  it('não mostra nada quando está tudo bem ou sem notas', () => {
    expect(belowMessage([g(8), g(null)], 6)).toBeNull()
    expect(belowMessage([], 6)).toBeNull()
  })
})

describe('leitura de nota e peso', () => {
  it('aceita vírgula ou ponto e deixa vazio como "ainda não saiu"', () => {
    expect(parseScore('7,5')).toEqual({ value: 7.5 })
    expect(parseScore(' 10 ')).toEqual({ value: 10 })
    expect(parseScore('')).toEqual({ value: null })
  })

  it('recusa nota fora de 0 a 10 ou que não é número', () => {
    expect(parseScore('11')).toHaveProperty('error')
    expect(parseScore('-1')).toHaveProperty('error')
    expect(parseScore('sete')).toHaveProperty('error')
  })

  it('peso precisa ser maior que zero', () => {
    expect(parseWeight('2')).toEqual({ value: 2 })
    expect(parseWeight('0,5')).toEqual({ value: 0.5 })
    expect(parseWeight('0')).toHaveProperty('error')
    expect(parseWeight('')).toHaveProperty('error')
  })

  it('formata com vírgula', () => {
    expect(formatScore(7.5)).toBe('7,5')
    expect(formatScore(6)).toBe('6,0')
    expect(formatScore(6.67)).toBe('6,67')
  })
})

describe('formulário da disciplina', () => {
  const draft: CourseDraft = {
    name: 'Machine Learning',
    code: 'ML',
    color: '#E9DDF0',
    teacher: '',
    schedule: '',
    term: '',
    status: 'cursando',
    passing_grade: '6',
  }

  it('aceita um formulário válido', () => {
    expect(validateCourse(draft)).toEqual({})
  })

  it('pede nome, sigla curta e média de 0 a 10', () => {
    expect(
      validateCourse({ ...draft, name: ' ', code: 'MUITO-LONGA', passing_grade: '12' }),
    ).toEqual({
      name: expect.any(String),
      code: expect.any(String),
      passing_grade: expect.any(String),
    })
  })

  it('sugere a sigla pelo nome', () => {
    expect(suggestCode('Frameworks Front-end')).toBe('FF')
    expect(suggestCode('Programação Orientada a Objetos')).toBe('POO')
    expect(suggestCode('Cálculo')).toBe('CÁ')
    expect(suggestCode('  ')).toBe('')
  })
})

describe('resumo do caderno', () => {
  it('conta as páginas', () => {
    expect(pagesLabel(0)).toBe('Nenhuma página')
    expect(pagesLabel(1)).toBe('1 página')
    expect(pagesLabel(12)).toBe('12 páginas')
  })

  it('diz quando foi a última edição', () => {
    const now = new Date(2027, 2, 10, 9, 0)
    expect(lastEditLabel(null, now)).toBeNull()
    expect(lastEditLabel(new Date(2027, 2, 10, 8, 0).toISOString(), now)).toBe('Editado hoje')
    expect(lastEditLabel(new Date(2027, 2, 9, 23, 30).toISOString(), now)).toBe('Editado ontem')
    expect(lastEditLabel(new Date(2027, 2, 5, 12, 0).toISOString(), now)).toBe('Editado há 5 dias')
    expect(lastEditLabel(new Date(2027, 1, 20, 12, 0).toISOString(), now)).toBe('Editado em 20/02')
    expect(lastEditLabel(new Date(2026, 11, 1, 12, 0).toISOString(), now)).toBe(
      'Editado em 01/12/2026',
    )
  })
})
