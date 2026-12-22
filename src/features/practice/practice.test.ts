import type { PracticeCourse, PracticeLog } from '../../lib/db'
import {
  dayLabel,
  formatAmount,
  formatMinutes,
  goalText,
  logSummary,
  parseDuration,
  parseGoal,
  practicedDays,
  practiceFrom,
  progressLabel,
  remainingLabel,
  validatePracticeCourse,
  validatePracticeLog,
  weekProgress,
} from './practice'

const MONDAY = '2026-12-21'
const WEDNESDAY = '2026-12-23'

function course(overrides: Partial<PracticeCourse> = {}): PracticeCourse {
  return {
    id: 'c1',
    user_id: 'u',
    name: 'Inglês',
    kind: 'idioma',
    platform: null,
    color: '#E9DDF0',
    goal_unit: 'minutos',
    weekly_goal: 150,
    position: 0,
    archived_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

let seq = 0
function log(overrides: Partial<PracticeLog> = {}): PracticeLog {
  seq++
  return {
    id: `l${seq}`,
    user_id: 'u',
    course_id: 'c1',
    practiced_on: WEDNESDAY,
    minutes: null,
    lessons: null,
    note: null,
    created_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

describe('tempo e quantidades', () => {
  it('formata minutos', () => {
    expect(formatMinutes(45)).toBe('45 min')
    expect(formatMinutes(60)).toBe('1h')
    expect(formatMinutes(150)).toBe('2h30')
    expect(formatMinutes(65)).toBe('1h05')
  })

  it('formata lições no singular e no plural', () => {
    expect(formatAmount(1, 'licoes')).toBe('1 lição')
    expect(formatAmount(3, 'licoes')).toBe('3 lições')
    expect(formatAmount(90, 'minutos')).toBe('1h30')
  })

  it('entende o tempo digitado de vários jeitos', () => {
    expect(parseDuration('30')).toBe(30)
    expect(parseDuration('30 min')).toBe(30)
    expect(parseDuration('1h')).toBe(60)
    expect(parseDuration('1h30')).toBe(90)
    expect(parseDuration(' 2H 15 ')).toBe(135)
    expect(parseDuration('1:45')).toBe(105)
    expect(parseDuration('1:75')).toBeNull()
    expect(parseDuration('meia hora')).toBeNull()
    expect(parseDuration('')).toBeNull()
  })

  it('meta da semana tem limites', () => {
    expect(parseGoal('2h30', 'minutos')).toBe(150)
    expect(parseGoal('0', 'minutos')).toBeNull()
    expect(parseGoal('200h', 'minutos')).toBeNull()
    expect(parseGoal('5', 'licoes')).toBe(5)
    expect(parseGoal('2h', 'licoes')).toBeNull()
  })

  it('o campo da meta volta no mesmo formato', () => {
    expect(goalText(course())).toBe('2h30')
    expect(goalText(course({ weekly_goal: 45 }))).toBe('45min')
    expect(parseGoal(goalText(course({ weekly_goal: 45 })), 'minutos')).toBe(45)
    expect(goalText(course({ goal_unit: 'licoes', weekly_goal: 5 }))).toBe('5')
  })

  it('resume o registro', () => {
    expect(logSummary(log({ minutes: 30, lessons: 2 }))).toBe('30 min · 2 lições')
    expect(logSummary(log({ lessons: 1 }))).toBe('1 lição')
  })
})

describe('progresso da semana', () => {
  const logs = [
    log({ minutes: 30, practiced_on: MONDAY }),
    log({ minutes: 45, lessons: 2 }),
    // Domingo anterior: fica fora da semana.
    log({ minutes: 60, practiced_on: '2026-12-20' }),
    // Outro curso.
    log({ course_id: 'c2', minutes: 100 }),
  ]

  it('soma só a semana e o curso, na unidade da meta', () => {
    expect(weekProgress(course(), logs, MONDAY)).toEqual({ done: 75, total: 150, percent: 50 })
    const lessons = course({ goal_unit: 'licoes', weekly_goal: 5 })
    expect(weekProgress(lessons, logs, MONDAY)).toEqual({ done: 2, total: 5, percent: 40 })
  })

  it('passa da meta sem estourar a barra', () => {
    const p = weekProgress(course({ weekly_goal: 60 }), logs, MONDAY)
    expect(p).toEqual({ done: 75, total: 60, percent: 100 })
  })

  it('marca os dias com prática', () => {
    expect(practicedDays('c1', logs, MONDAY)).toEqual([
      true,
      false,
      true,
      false,
      false,
      false,
      false,
    ])
  })

  it('textos do cartão', () => {
    const c = course()
    const p = weekProgress(c, logs, MONDAY)
    expect(progressLabel(c, p)).toBe('1h15 de 2h30')
    expect(remainingLabel(c, p, WEDNESDAY)).toBe('Faltam 1h15 · 5 dias até domingo')
    expect(remainingLabel(c, p, '2026-12-27')).toBe('Faltam 1h15 · hoje é o último dia')
    expect(remainingLabel(c, { done: 150, total: 150, percent: 100 }, WEDNESDAY)).toBe(
      'Meta da semana batida!',
    )
    const l = course({ goal_unit: 'licoes', weekly_goal: 3 })
    expect(remainingLabel(l, { done: 2, total: 3, percent: 67 }, WEDNESDAY)).toBe(
      'Falta 1 lição · 5 dias até domingo',
    )
  })

  it('carrega quatro semanas', () => {
    expect(practiceFrom(WEDNESDAY)).toBe('2026-11-30')
  })

  it('nomeia os dias', () => {
    expect(dayLabel(WEDNESDAY, WEDNESDAY)).toBe('hoje')
    expect(dayLabel('2026-12-22', WEDNESDAY)).toBe('ontem')
    expect(dayLabel(MONDAY, WEDNESDAY)).toMatch(/^seg.*21\/12$/)
  })
})

describe('validação', () => {
  it('curso precisa de nome e meta', () => {
    const draft = {
      name: ' ',
      kind: 'idioma' as const,
      platform: '',
      color: '#E9DDF0',
      goal_unit: 'minutos' as const,
      weekly_goal: 'muito',
    }
    expect(Object.keys(validatePracticeCourse(draft))).toEqual(['name', 'weekly_goal'])
    expect(validatePracticeCourse({ ...draft, name: 'Inglês', weekly_goal: '2h' })).toEqual({})
  })

  it('registro precisa de tempo ou lições, no campo da unidade', () => {
    const draft = { course_id: 'c1', practiced_on: WEDNESDAY, minutes: '', lessons: '', note: '' }
    expect(validatePracticeLog(draft, WEDNESDAY, 'minutos')).toEqual({
      minutes: 'Quanto tempo você praticou?',
    })
    expect(validatePracticeLog(draft, WEDNESDAY, 'licoes')).toEqual({
      lessons: 'Quantas lições você fez?',
    })
    expect(validatePracticeLog({ ...draft, lessons: '2' }, WEDNESDAY, 'minutos')).toEqual({})
  })

  it('recusa dia futuro e valores fora do limite', () => {
    const draft = {
      course_id: 'c1',
      practiced_on: '2026-12-24',
      minutes: '25h',
      lessons: '0',
      note: '',
    }
    expect(Object.keys(validatePracticeLog(draft, WEDNESDAY, 'minutos')).sort()).toEqual([
      'lessons',
      'minutes',
      'practiced_on',
    ])
  })
})
