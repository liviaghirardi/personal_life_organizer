import { occurrencesBetween, toRRule } from '../items/recurrence'
import { monthEnd, openMonths, previousGoal, previousMonth, suggestedMonth } from './selfReviews'

describe('autoavaliação mensal', () => {
  it('último dia de cada mês, inclusive fevereiro', () => {
    expect(monthEnd('2026-12-23')).toBe('2026-12-31')
    expect(monthEnd('2027-01-31')).toBe('2027-01-31')
    expect(monthEnd('2027-02-01')).toBe('2027-02-28')
    expect(monthEnd('2028-02-10')).toBe('2028-02-29')
    expect(monthEnd('2027-04-30')).toBe('2027-04-30')
  })

  it('a regra gravada no banco cai no último dia de todos os meses', () => {
    const rrule = 'FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1'
    expect(toRRule({ freq: 'MONTHLY', interval: 1, byDay: [], monthDay: 31 })).toBe(rrule)
    expect(occurrencesBetween({ date: '2026-12-31', rrule }, '2026-12-01', '2027-04-30')).toEqual([
      '2026-12-31',
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ])
  })

  it('meses livres: do atual para trás, sem os já feitos', () => {
    const open = openMonths([{ month: '2026-12-01' }, { month: '2026-10-01' }], '2026-12-23')
    expect(open).toHaveLength(10)
    expect(open.slice(0, 2)).toEqual(['2026-11-01', '2026-09-01'])
    expect(open.at(-1)).toBe('2026-01-01')
  })

  it('sugere o mês atual, ou o que acabou nos primeiros dias', () => {
    expect(suggestedMonth(openMonths([], '2026-12-31'), '2026-12-31')).toBe('2026-12-01')
    expect(suggestedMonth(openMonths([], '2027-01-03'), '2027-01-03')).toBe('2026-12-01')
    expect(suggestedMonth(openMonths([], '2027-01-08'), '2027-01-08')).toBe('2027-01-01')
    const done = openMonths([{ month: '2026-12-01' }], '2027-01-03')
    expect(suggestedMonth(done, '2027-01-03')).toBe('2027-01-01')
  })

  it('traz a meta do mês anterior, atravessando o ano', () => {
    expect(previousMonth('2027-01-01')).toBe('2026-12-01')
    const list = [{ month: '2026-12-01', goal: 'Delegar mais' }]
    expect(previousGoal(list, '2027-01-01')).toBe('Delegar mais')
    expect(previousGoal(list, '2026-12-01')).toBe('')
  })
})
