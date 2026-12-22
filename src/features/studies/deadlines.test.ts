import {
  type DeadlineLike,
  deadlineWhen,
  forCourse,
  remindersLabel,
  timeLeft,
  titleInCourse,
  upcoming,
  validateDeadline,
} from './deadlines'

const TODAY = '2027-03-08'

function d(title: string, date: string | null, done = false, start_time: string | null = null) {
  return {
    kind: 'prova',
    items: {
      title,
      date,
      start_time,
      item_completions: done && date ? [{ occurrence_date: date }] : [],
    },
  } satisfies DeadlineLike
}

describe('timeLeft', () => {
  it.each([
    ['2027-03-08', 'Hoje', 'urgente'],
    ['2027-03-09', 'Amanhã', 'urgente'],
    ['2027-03-11', 'Faltam 3 dias', 'perto'],
    ['2027-03-20', 'Faltam 12 dias', 'longe'],
    ['2027-03-07', 'Atrasado há 1 dia', 'atrasado'],
    ['2027-03-01', 'Atrasado há 7 dias', 'atrasado'],
  ])('%s → %s', (date, label, tone) => {
    expect(timeLeft(d('P1', date), TODAY)).toEqual({ label, tone })
  })

  it('prazo concluído mostra "Feito", mesmo atrasado', () => {
    expect(timeLeft(d('P1', '2027-03-01', true), TODAY)).toEqual({ label: 'Feito', tone: 'feito' })
  })
})

describe('ordem', () => {
  const list = [
    d('Longe', '2027-04-01'),
    d('Feito', '2027-03-10', true),
    d('Atrasado', '2027-03-05'),
    d('Noite', '2027-03-10', false, '19:00:00'),
    d('Manhã', '2027-03-10', false, '08:00:00'),
  ]

  it('próximos: só os pendentes, atrasados primeiro, por data e horário', () => {
    expect(upcoming(list).map((x) => x.items.title)).toEqual([
      'Atrasado',
      'Manhã',
      'Noite',
      'Longe',
    ])
  })

  it('na disciplina, os feitos vão para o fim', () => {
    expect(forCourse(list).map((x) => x.items.title)).toEqual([
      'Atrasado',
      'Manhã',
      'Noite',
      'Longe',
      'Feito',
    ])
  })
})

describe('textos', () => {
  it('tira a disciplina do título dentro da disciplina', () => {
    expect(titleInCourse('P1 · FF', { code: 'FF', name: 'Frameworks' })).toBe('P1')
    expect(
      titleInCourse('Trabalho · Machine Learning', { code: null, name: 'Machine Learning' }),
    ).toBe('Trabalho')
    expect(titleInCourse('P1 renomeada', { code: 'FF', name: 'Frameworks' })).toBe('P1 renomeada')
  })

  it('data curta, com horário e ano quando é outro', () => {
    expect(deadlineWhen('2027-03-10', null, TODAY)).toBe('10/03')
    expect(deadlineWhen('2027-03-10', '23:59:00', TODAY)).toBe('10/03 · 23:59')
    expect(deadlineWhen('2028-01-05', null, TODAY)).toBe('05/01/2028')
  })

  it('descreve os lembretes', () => {
    expect(remindersLabel([4320, 1440])).toBe('Lembretes 3 dias e 1 dia antes')
    expect(remindersLabel([1440, 10080, 4320])).toBe('Lembretes 7 dias, 3 dias e 1 dia antes')
    expect(remindersLabel([4320, 0])).toBe('Lembretes 3 dias antes e no dia')
    expect(remindersLabel([0])).toBe('Lembrete no dia')
    expect(remindersLabel([null])).toBe('Sem lembretes')
  })
})

describe('validateDeadline', () => {
  const ok = {
    title: 'P1',
    kind: 'prova',
    date: '2027-03-10',
    time: '',
    notes: '',
    remindDays: [],
  } as const

  it('pede nome e data', () => {
    expect(validateDeadline({ ...ok, remindDays: [3, 1] })).toEqual({})
    expect(validateDeadline({ ...ok, title: ' ', date: '', remindDays: [] })).toEqual({
      title: expect.any(String),
      date: expect.any(String),
    })
  })
})
