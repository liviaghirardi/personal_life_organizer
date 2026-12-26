import { addDays, type ISODate, startOfWeek, weekdayIndex } from '../../lib/dates'
import type { PracticeCourse, PracticeGoalUnit, PracticeKind, PracticeLog } from '../../lib/db'
import type { Progress } from '../studies/contest'

export const KIND_LABELS: Record<PracticeKind, string> = {
  idioma: 'Idioma',
  curso: 'Curso',
}

export const UNIT_LABELS: Record<PracticeGoalUnit, string> = {
  minutos: 'Tempo',
  licoes: 'Lições',
}

/** Semanas de histórico carregadas (a atual e as três anteriores). */
export const HISTORY_WEEKS = 4

/** Primeiro dia carregado: a segunda-feira de três semanas atrás. */
export function practiceFrom(today: ISODate): ISODate {
  return addDays(startOfWeek(today), -7 * (HISTORY_WEEKS - 1))
}

/** Tempo para ler: "45 min", "1h", "2h30". */
export function formatMinutes(total: number): string {
  if (total < 60) return `${total} min`
  const h = Math.floor(total / 60)
  const m = total % 60
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`
}

export function formatAmount(amount: number, unit: PracticeGoalUnit): string {
  if (unit === 'minutos') return formatMinutes(amount)
  return amount === 1 ? '1 lição' : `${amount} lições`
}

/**
 * Lê um tempo digitado: "90" (minutos), "90 min", "1h", "1h30", "1:30".
 * Devolve null se não der para entender.
 */
export function parseDuration(text: string): number | null {
  const v = text.trim().toLowerCase().replace(/\s+/g, '')
  let m = /^(\d{1,5})(min)?$/.exec(v)
  if (m) return Number(m[1])
  m = /^(\d{1,3})h(\d{1,2})?(min)?$/.exec(v)
  if (m) return Number(m[1]) * 60 + Number(m[2] ?? 0)
  m = /^(\d{1,3}):(\d{2})$/.exec(v)
  if (m && Number(m[2]) < 60) return Number(m[1]) * 60 + Number(m[2])
  return null
}

/** Número inteiro positivo digitado; null se não for. */
export function parseCount(text: string): number | null {
  const v = text.trim()
  return /^\d{1,5}$/.test(v) ? Number(v) : null
}

/** Quanto um registro conta para a meta do curso. */
export function logAmount(
  log: Pick<PracticeLog, 'minutes' | 'lessons'>,
  unit: PracticeGoalUnit,
): number {
  return (unit === 'minutos' ? log.minutes : log.lessons) ?? 0
}

function inWeek(log: PracticeLog, weekStart: ISODate) {
  return log.practiced_on >= weekStart && log.practiced_on <= addDays(weekStart, 6)
}

export function weekProgress(
  course: PracticeCourse,
  logs: PracticeLog[],
  weekStart: ISODate,
): Progress {
  const done = logs
    .filter((l) => l.course_id === course.id && inWeek(l, weekStart))
    .reduce((sum, l) => sum + logAmount(l, course.goal_unit), 0)
  const total = course.weekly_goal
  return { done, total, percent: Math.min(100, Math.round((done / total) * 100)) }
}

/** Dias da semana (segunda a domingo) com alguma prática do curso. */
export function practicedDays(courseId: string, logs: PracticeLog[], weekStart: ISODate) {
  const days = Array<boolean>(7).fill(false)
  for (const l of logs) {
    if (l.course_id === courseId && inWeek(l, weekStart)) days[weekdayIndex(l.practiced_on)] = true
  }
  return days
}

export function goalLabel(course: PracticeCourse): string {
  return `Meta: ${formatAmount(course.weekly_goal, course.goal_unit)} por semana`
}

export function progressLabel(course: PracticeCourse, p: Progress): string {
  return `${formatAmount(p.done, course.goal_unit)} de ${formatAmount(p.total, course.goal_unit)}`
}

/** "Faltam 1h15 · 4 dias até domingo" ou "Meta da semana batida!". */
export function remainingLabel(course: PracticeCourse, p: Progress, today: ISODate): string {
  if (p.done >= p.total) return 'Meta da semana batida!'
  const left = formatAmount(p.total - p.done, course.goal_unit)
  const days = 7 - weekdayIndex(today)
  const when = days === 1 ? 'hoje é o último dia' : `${days} dias até domingo`
  return `${course.goal_unit === 'licoes' && p.total - p.done === 1 ? 'Falta' : 'Faltam'} ${left} · ${when}`
}

/** "30 min · 2 lições". */
export function logSummary(log: PracticeLog): string {
  return [
    log.minutes && formatMinutes(log.minutes),
    log.lessons && formatAmount(log.lessons, 'licoes'),
  ]
    .filter(Boolean)
    .join(' · ')
}

const dayFormat = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  timeZone: 'UTC',
})

/** "hoje", "ontem" ou "seg., 21/12". */
export function dayLabel(day: ISODate, today: ISODate): string {
  if (day === today) return 'hoje'
  if (day === addDays(today, -1)) return 'ontem'
  return dayFormat.format(new Date(`${day}T00:00:00Z`))
}

// ------------------------------------------------------------------ formulários

export type PracticeCourseDraft = {
  name: string
  kind: PracticeKind
  platform: string
  color: string
  goal_unit: PracticeGoalUnit
  weekly_goal: string
}
export type PracticeCourseErrors = Partial<Record<'name' | 'weekly_goal', string>>

export const MAX_WEEKLY_LESSONS = 1000

/** Meta digitada na unidade escolhida; null se for inválida. */
export function parseGoal(text: string, unit: PracticeGoalUnit): number | null {
  const n = unit === 'minutos' ? parseDuration(text) : parseCount(text)
  if (n === null || n < 1) return null
  return n <= (unit === 'minutos' ? 7 * 24 * 60 : MAX_WEEKLY_LESSONS) ? n : null
}

export function validatePracticeCourse(d: PracticeCourseDraft): PracticeCourseErrors {
  const errors: PracticeCourseErrors = {}
  if (!d.name.trim()) errors.name = 'Dê um nome ao curso.'
  if (parseGoal(d.weekly_goal, d.goal_unit) === null) {
    errors.weekly_goal =
      d.goal_unit === 'minutos'
        ? 'Informe a meta da semana, ex.: 2h30 ou 150 (minutos).'
        : `Informe quantas lições por semana, de 1 a ${MAX_WEEKLY_LESSONS}.`
  }
  return errors
}

/** Valor do campo da meta ao editar: "2h30" ou "5". */
export function goalText(course: PracticeCourse): string {
  return course.goal_unit === 'minutos'
    ? formatMinutes(course.weekly_goal).replace(' ', '')
    : String(course.weekly_goal)
}

export type PracticeLogDraft = {
  course_id: string
  practiced_on: ISODate
  minutes: string
  lessons: string
  note: string
}
export type PracticeLogErrors = Partial<
  Record<'course_id' | 'practiced_on' | 'minutes' | 'lessons', string>
>

/** Atalhos de tempo do registro rápido, em minutos. */
export const QUICK_MINUTES = [15, 30, 45, 60] as const

export function validatePracticeLog(
  d: PracticeLogDraft,
  today: ISODate,
  unit: PracticeGoalUnit,
): PracticeLogErrors {
  const errors: PracticeLogErrors = {}
  if (!d.course_id) errors.course_id = 'Escolha o curso.'
  if (!d.practiced_on) errors.practiced_on = 'Informe o dia.'
  else if (d.practiced_on > today) errors.practiced_on = 'A prática não pode ser num dia futuro.'

  const minutes = d.minutes.trim() ? parseDuration(d.minutes) : null
  const lessons = d.lessons.trim() ? parseCount(d.lessons) : null
  if (d.minutes.trim() && (minutes === null || minutes < 1 || minutes > 1440)) {
    errors.minutes = 'Informe o tempo, ex.: 30 ou 1h15 (até 24h).'
  }
  if (d.lessons.trim() && (lessons === null || lessons < 1 || lessons > 200)) {
    errors.lessons = 'Informe de 1 a 200 lições.'
  }
  if (!d.minutes.trim() && !d.lessons.trim()) {
    errors[unit === 'minutos' ? 'minutes' : 'lessons'] =
      unit === 'minutos' ? 'Quanto tempo você praticou?' : 'Quantas lições você fez?'
  }
  return errors
}
