/**
 * Datas do LUNÉ são dias de calendário (AAAA-MM-DD), sem fuso.
 * As contas são feitas em UTC só para não sofrer com horário de verão.
 */

export type ISODate = string

const DAY_MS = 86_400_000

export function parseISODate(value: ISODate): Date {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export function toISODate(date: Date): ISODate {
  return date.toISOString().slice(0, 10)
}

/** Hoje no fuso do aparelho. */
export function todayISO(now = new Date()): ISODate {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDays(value: ISODate, days: number): ISODate {
  return toISODate(new Date(parseISODate(value).getTime() + days * DAY_MS))
}

/** Diferença em dias inteiros (b - a). */
export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / DAY_MS)
}

/** 0 = segunda ... 6 = domingo. */
export function weekdayIndex(value: ISODate): number {
  return (parseISODate(value).getUTCDay() + 6) % 7
}

/** Segunda-feira da semana da data. */
export function startOfWeek(value: ISODate): ISODate {
  return addDays(value, -weekdayIndex(value))
}

/** Monta uma data; null se ela não existir (ex.: 31 de abril). */
export function makeISODate(year: number, month1: number, day: number): ISODate | null {
  const date = new Date(Date.UTC(year, month1 - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month1 - 1) return null
  return toISODate(date)
}
