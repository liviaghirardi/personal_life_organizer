import { addDays, makeISODate, startOfWeek, todayISO, weekdayIndex } from '../../lib/dates'
import {
  describeRepeat,
  expandOccurrences,
  nextOccurrence,
  occurrencesBetween,
  parseRRule,
  toRRule,
} from './recurrence'

// 2026-12-21 é uma segunda-feira.
const MON = '2026-12-21'

const occ = (rrule: string | null, from: string, to: string, date: string | null = MON) =>
  occurrencesBetween({ date, rrule }, from, to)

describe('datas', () => {
  it('calcula dia da semana e início da semana', () => {
    expect(weekdayIndex(MON)).toBe(0)
    expect(weekdayIndex('2026-12-27')).toBe(6)
    expect(startOfWeek('2026-12-24')).toBe(MON)
  })

  it('atravessa meses, anos e o horário de verão sem errar o dia', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-10-17', 1)).toBe('2026-10-18')
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  })

  it('reconhece datas que não existem', () => {
    expect(makeISODate(2027, 4, 31)).toBeNull()
    expect(makeISODate(2027, 2, 29)).toBeNull()
    expect(makeISODate(2028, 2, 29)).toBe('2028-02-29')
  })

  it('usa o dia local do aparelho para "hoje"', () => {
    expect(todayISO(new Date(2026, 11, 20, 23, 59))).toBe('2026-12-20')
  })
})

describe('parseRRule e toRRule', () => {
  it('ida e volta', () => {
    for (const rule of [
      'FREQ=DAILY',
      'FREQ=DAILY;INTERVAL=2',
      'FREQ=WEEKLY;BYDAY=MO,WE,FR',
      'FREQ=MONTHLY;INTERVAL=3',
      'FREQ=YEARLY',
      'FREQ=WEEKLY;UNTIL=20270131',
      'FREQ=DAILY;COUNT=10',
    ]) {
      expect(toRRule(parseRRule(rule)!)).toBe(rule)
    }
  })

  it('aceita prefixo RRULE:, minúsculas e UNTIL com hora', () => {
    expect(parseRRule('RRULE:freq=weekly;byday=we,mo')).toEqual({
      freq: 'WEEKLY',
      interval: 1,
      byDay: ['MO', 'WE'],
    })
    expect(parseRRule('FREQ=DAILY;UNTIL=20270131T235959Z')?.until).toBe('2027-01-31')
  })

  it('recusa o que não entende, em vez de adivinhar', () => {
    expect(parseRRule(null)).toBeNull()
    expect(parseRRule('')).toBeNull()
    expect(parseRRule('FREQ=HOURLY')).toBeNull()
    expect(parseRRule('FREQ=DAILY;INTERVAL=0')).toBeNull()
    expect(parseRRule('FREQ=WEEKLY;BYDAY=XX')).toBeNull()
    expect(parseRRule('FREQ=MONTHLY;BYDAY=MO')).toBeNull()
    expect(parseRRule('FREQ=WEEKLY;BYMONTHDAY=15')).toBeNull()
    expect(parseRRule('FREQ=MONTHLY;BYMONTHDAY=1,15')).toBeNull()
    expect(parseRRule('FREQ=MONTHLY;BYMONTHDAY=31')).toBeNull()
    expect(parseRRule('FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=1')).toBeNull()
    expect(parseRRule('FREQ=DAILY;UNTIL=20270231')).toBeNull()
  })
})

describe('occurrencesBetween', () => {
  it('item sem repetição aparece só no próprio dia', () => {
    expect(occ(null, MON, '2026-12-27')).toEqual([MON])
    expect(occ(null, '2026-12-22', '2026-12-27')).toEqual([])
  })

  it('item sem data não aparece no calendário', () => {
    expect(occ('FREQ=DAILY', MON, '2026-12-27', null)).toEqual([])
  })

  it('todo dia', () => {
    expect(occ('FREQ=DAILY', '2026-12-25', '2026-12-27')).toEqual([
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
    ])
  })

  it('a cada 2 dias, contando a partir do início', () => {
    expect(occ('FREQ=DAILY;INTERVAL=2', '2026-12-22', '2026-12-27')).toEqual([
      '2026-12-23',
      '2026-12-25',
      '2026-12-27',
    ])
  })

  it('nunca antes da data de início', () => {
    expect(occ('FREQ=DAILY', '2026-12-01', '2026-12-22')).toEqual([MON, '2026-12-22'])
  })

  it('dias específicos da semana', () => {
    expect(occ('FREQ=WEEKLY;BYDAY=MO,WE,FR', MON, '2026-12-31')).toEqual([
      '2026-12-21',
      '2026-12-23',
      '2026-12-25',
      '2026-12-28',
      '2026-12-30',
    ])
  })

  it('toda semana sem BYDAY usa o dia da semana do início', () => {
    expect(occ('FREQ=WEEKLY', MON, '2027-01-10', '2026-12-24')).toEqual([
      '2026-12-24',
      '2026-12-31',
      '2027-01-07',
    ])
  })

  it('a cada 2 semanas, com início no meio da semana', () => {
    // Começa numa quarta: a segunda daquela semana já passou e não conta.
    expect(occ('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE', MON, '2027-01-17', '2026-12-23')).toEqual([
      '2026-12-23',
      '2027-01-04',
      '2027-01-06',
    ])
  })

  it('todo mês no mesmo dia', () => {
    expect(occ('FREQ=MONTHLY', '2026-12-01', '2027-03-31', '2026-12-10')).toEqual([
      '2026-12-10',
      '2027-01-10',
      '2027-02-10',
      '2027-03-10',
    ])
  })

  it('todo dia 31 pula os meses sem dia 31', () => {
    expect(occ('FREQ=MONTHLY', '2027-01-01', '2027-05-31', '2027-01-31')).toEqual([
      '2027-01-31',
      '2027-03-31',
      '2027-05-31',
    ])
  })

  it('a cada 3 meses, atravessando o ano', () => {
    expect(occ('FREQ=MONTHLY;INTERVAL=3', '2026-11-01', '2027-12-31', '2026-11-15')).toEqual([
      '2026-11-15',
      '2027-02-15',
      '2027-05-15',
      '2027-08-15',
      '2027-11-15',
    ])
  })

  it('todo ano, e 29/02 só em ano bissexto', () => {
    expect(occ('FREQ=YEARLY', '2028-01-01', '2033-12-31', '2028-02-29')).toEqual([
      '2028-02-29',
      '2032-02-29',
    ])
  })

  it('respeita UNTIL (inclusive) e COUNT', () => {
    expect(occ('FREQ=DAILY;UNTIL=20261223', MON, '2026-12-31')).toEqual([
      MON,
      '2026-12-22',
      '2026-12-23',
    ])
    // COUNT conta desde o início, mesmo fora do período pedido.
    expect(occ('FREQ=DAILY;COUNT=3', '2026-12-22', '2026-12-31')).toEqual([
      '2026-12-22',
      '2026-12-23',
    ])
  })

  it('período invertido não gera nada', () => {
    expect(occ('FREQ=DAILY', '2026-12-27', MON)).toEqual([])
  })

  it('aguenta itens que começaram há anos', () => {
    expect(occ('FREQ=DAILY', '2026-12-21', '2026-12-21', '2016-01-01')).toEqual(['2026-12-21'])
  })
})

describe('expandOccurrences', () => {
  const habit = { id: 'h', date: MON, rrule: 'FREQ=DAILY', start_time: null }
  const aula = { id: 'a', date: '2026-12-22', rrule: null, start_time: '19:00:00' }
  const cedo = { id: 'c', date: '2026-12-22', rrule: null, start_time: '07:30:00' }

  it('concluir uma ocorrência não conclui as outras', () => {
    const list = expandOccurrences(
      [habit],
      [{ item_id: 'h', occurrence_date: MON }],
      MON,
      '2026-12-23',
    )
    expect(list.map((o) => [o.date, o.done])).toEqual([
      [MON, true],
      ['2026-12-22', false],
      ['2026-12-23', false],
    ])
  })

  it('ordena por dia e, no dia, dia inteiro antes dos horários', () => {
    const list = expandOccurrences([aula, habit, cedo], [], '2026-12-22', '2026-12-22')
    expect(list.map((o) => o.item.id)).toEqual(['h', 'c', 'a'])
  })
})

describe('nextOccurrence', () => {
  it('acha a próxima a partir de hoje', () => {
    expect(nextOccurrence({ date: '2026-12-10', rrule: 'FREQ=MONTHLY' }, '2026-12-20')).toBe(
      '2027-01-10',
    )
    expect(nextOccurrence({ date: '2026-12-10', rrule: null }, '2026-12-20')).toBeNull()
  })
})

describe('describeRepeat', () => {
  const d = (rule: string | null, start: string | null = MON) =>
    describeRepeat(parseRRule(rule), start)

  it('fala como gente', () => {
    expect(d(null)).toBe('Não se repete')
    expect(d('FREQ=DAILY')).toBe('Todo dia')
    expect(d('FREQ=DAILY;INTERVAL=3')).toBe('A cada 3 dias')
    expect(d('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR')).toBe('De segunda a sexta')
    expect(d('FREQ=WEEKLY;BYDAY=MO,WE')).toBe('Toda segunda e quarta')
    expect(d('FREQ=WEEKLY;BYDAY=MO,WE,FR')).toBe('Toda segunda, quarta e sexta')
    expect(d('FREQ=WEEKLY;BYDAY=SA')).toBe('Todo sábado')
    expect(d('FREQ=WEEKLY')).toBe('Toda segunda')
    expect(d('FREQ=WEEKLY;INTERVAL=2;BYDAY=TU')).toBe('A cada 2 semanas (terça)')
    expect(d('FREQ=MONTHLY', '2026-12-10')).toBe('Todo mês no dia 10')
    expect(d('FREQ=MONTHLY;INTERVAL=6', '2026-12-10')).toBe('A cada 6 meses no dia 10')
    expect(d('FREQ=MONTHLY;BYMONTHDAY=5', '2026-12-05')).toBe('Todo mês no dia 5')
    expect(d('FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1', '2026-12-30')).toBe(
      'Todo mês no dia 30 (ou no último dia)',
    )
    expect(d('FREQ=YEARLY')).toBe('Todo ano')
    expect(d('FREQ=DAILY;UNTIL=20270131')).toBe('Todo dia, até 31/01/2027')
    expect(d('FREQ=DAILY;COUNT=5')).toBe('Todo dia, 5 vezes')
  })
})

describe('dia fixo do mês (contas a pagar)', () => {
  it('lê e escreve as duas formas', () => {
    expect(parseRRule('FREQ=MONTHLY;BYMONTHDAY=10')).toEqual({
      freq: 'MONTHLY',
      interval: 1,
      byDay: [],
      monthDay: 10,
    })
    const r = parseRRule('FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1')
    expect(r?.monthDay).toBe(31)
    expect(toRRule({ freq: 'MONTHLY', interval: 1, byDay: [], monthDay: 10 })).toBe(
      'FREQ=MONTHLY;BYMONTHDAY=10',
    )
    expect(toRRule({ freq: 'MONTHLY', interval: 1, byDay: [], monthDay: 30 })).toBe(
      'FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1',
    )
    // Fora do MONTHLY o dia fixo não é escrito.
    expect(toRRule({ freq: 'WEEKLY', interval: 1, byDay: ['MO'], monthDay: 10 })).toBe(
      'FREQ=WEEKLY;BYDAY=MO',
    )
  })

  it('dia 31 cai no último dia dos meses mais curtos, sem pular nenhum', () => {
    expect(
      occ(
        'FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1',
        '2027-01-01',
        '2027-05-31',
        '2027-01-31',
      ),
    ).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31'])
  })

  it('dia 29 respeita o ano bissexto', () => {
    expect(
      occ('FREQ=MONTHLY;BYMONTHDAY=28,29;BYSETPOS=-1', '2028-01-01', '2028-03-31', '2028-01-29'),
    ).toEqual(['2028-01-29', '2028-02-29', '2028-03-29'])
  })

  it('não gera nada antes da data de início', () => {
    expect(occ('FREQ=MONTHLY;BYMONTHDAY=10', '2026-12-01', '2027-02-28', '2026-12-15')).toEqual([
      '2027-01-10',
      '2027-02-10',
    ])
  })
})
