import type { GoogleCalendarEvent } from '../../lib/db'
import { googleEntries } from './events'

const event = (
  starts_on: string,
  start_time: string | null,
  ends_on: string,
  end_time: string | null,
): GoogleCalendarEvent => ({
  user_id: 'u',
  calendar_id: 'c',
  event_id: 'e',
  title: 'X',
  link: null,
  starts_on,
  start_time,
  ends_on,
  end_time,
})
const days = (e: GoogleCalendarEvent) =>
  googleEntries([e], [], '2027-01-01', '2027-01-31').map((d) => [d.date, d.start_time, d.end_time])

describe('dias de um compromisso do Google', () => {
  it('no mesmo dia, com horário', () => {
    expect(days(event('2027-01-05', '09:00:00', '2027-01-05', '10:00:00'))).toEqual([
      ['2027-01-05', '09:00:00', '10:00:00'],
    ])
  })
  it('que passa da meia-noite fica no dia em que começa', () => {
    const night = [['2027-01-05', '22:00:00', '24:00:00']]
    expect(days(event('2027-01-05', '22:00:00', '2027-01-06', '02:00:00'))).toEqual(night)
    expect(days(event('2027-01-05', '22:00:00', '2027-01-06', '00:00:00'))).toEqual(night)
  })
  it('de um dia ou mais ocupa cada dia inteiro', () => {
    expect(days(event('2027-01-05', '18:00:00', '2027-01-07', '00:00:00'))).toEqual([
      ['2027-01-05', null, null],
      ['2027-01-06', null, null],
    ])
    expect(days(event('2027-01-05', null, '2027-01-06', null))).toHaveLength(2)
  })
  it('só o que cai no período', () => {
    expect(days(event('2026-12-30', null, '2027-01-02', null)).map((d) => d[0])).toEqual([
      '2027-01-01',
      '2027-01-02',
    ])
  })
})
