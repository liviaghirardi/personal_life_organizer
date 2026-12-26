/**
 * Contas do treino: plano do dia, séries e comparação com a semana anterior.
 * Cargas somadas em centésimos de kg, para 42,5 + 0,1 não virar 42,599999.
 */
import { addDays, type ISODate, startOfWeek } from '../../lib/dates'
import type { WorkoutExercise, WorkoutSet } from '../../lib/db'

export const WEEKDAY_NAMES = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']

/** Exercícios do dia da semana (0 = segunda), na ordem do plano. */
export function exercisesOfDay(exercises: WorkoutExercise[], weekday: number): WorkoutExercise[] {
  return exercises
    .filter((e) => e.weekday === weekday)
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, 'pt-BR'))
}

/** "3 × 8 a 12", "3 séries", "10 repetições" ou null sem meta. */
export function targetLabel(
  e: Pick<WorkoutExercise, 'target_sets' | 'target_reps'>,
): string | null {
  const reps = e.target_reps?.trim()
  if (e.target_sets && reps) return `${e.target_sets} × ${reps}`
  if (e.target_sets) return `${e.target_sets} ${e.target_sets === 1 ? 'série' : 'séries'}`
  if (reps) return `${reps} repetições`
  return null
}

/** "21/12". */
export function shortDate(date: ISODate): string {
  const [, m, d] = date.split('-')
  return `${d}/${m}`
}

const kg = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

/** 42.5 → "42,5 kg"; 1200 → "1.200 kg". */
export const formatKg = (value: number) => `${kg.format(value)} kg`

/** "10 × 42,5 kg" ou "10 repetições" sem carga. */
export function setLabel(s: Pick<WorkoutSet, 'reps' | 'load_kg'>): string {
  return s.load_kg === null || s.load_kg === 0
    ? `${s.reps} ${s.reps === 1 ? 'repetição' : 'repetições'}`
    : `${s.reps} × ${formatKg(s.load_kg)}`
}

/**
 * Lê a carga digitada: "42,5", "40", "40 kg". Vazio = sem carga (null).
 * Devolve undefined se não for um número válido.
 */
export function parseLoad(text: string): number | null | undefined {
  const s = text
    .trim()
    .replace(/\s*kg$/i, '')
    .replace(',', '.')
  if (!s) return null
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(s)) return undefined
  const value = Number(s)
  return value <= 2000 ? value : undefined
}

const norm = (s: string) => s.trim().toLocaleLowerCase('pt-BR')

/**
 * Série do exercício: pela ligação ou, se o exercício saiu do plano e voltou
 * com outro id, pelo nome.
 */
export function belongsTo(s: WorkoutSet, e: WorkoutExercise): boolean {
  return s.exercise_id ? s.exercise_id === e.id : norm(s.exercise_name) === norm(e.name)
}

/** Séries do exercício no dia, na ordem em que foram feitas. */
export function setsOfDay(sets: WorkoutSet[], e: WorkoutExercise, day: ISODate): WorkoutSet[] {
  return sets
    .filter((s) => s.done_on === day && belongsTo(s, e))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
}

export type SessionStats = {
  sets: number
  reps: number
  /** Maior carga do dia; null se todas foram sem carga. */
  topLoad: number | null
  /** Soma de repetições × carga, em kg. */
  volume: number
}

export function sessionStats(sets: WorkoutSet[]): SessionStats {
  let reps = 0
  let top: number | null = null
  let volume = 0
  for (const s of sets) {
    reps += s.reps
    if (s.load_kg !== null && s.load_kg > 0) {
      const load = Math.round(s.load_kg * 100)
      top = top === null ? load : Math.max(top, load)
      volume += load * s.reps
    }
  }
  return { sets: sets.length, reps, topLoad: top === null ? null : top / 100, volume: volume / 100 }
}

/** Da segunda da semana passada até o domingo desta semana. */
export function workoutRange(today: ISODate): { from: ISODate; to: ISODate } {
  const monday = startOfWeek(today)
  return { from: addDays(monday, -7), to: addDays(monday, 6) }
}

export type PreviousSession = { day: ISODate; sets: WorkoutSet[]; stats: SessionStats }

/** O último dia da semana passada em que o exercício foi feito. */
export function previousSession(
  sets: WorkoutSet[],
  e: WorkoutExercise,
  today: ISODate,
): PreviousSession | null {
  const monday = startOfWeek(today)
  const from = addDays(monday, -7)
  const mine = sets.filter((s) => s.done_on >= from && s.done_on < monday && belongsTo(s, e))
  if (mine.length === 0) return null
  const day = mine.reduce((last, s) => (s.done_on > last ? s.done_on : last), mine[0].done_on)
  const daySets = mine
    .filter((s) => s.done_on === day)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  return { day, sets: daySets, stats: sessionStats(daySets) }
}

export type Trend = 'subiu' | 'igual' | 'desceu'

export type Comparison = { trend: Trend; text: string }

/**
 * Hoje contra a semana passada: pela carga máxima quando há carga, senão pelo
 * total de repetições.
 */
export function compareSessions(today: SessionStats, before: SessionStats): Comparison | null {
  if (today.sets === 0) return null
  if (today.topLoad !== null && before.topLoad !== null) {
    const diff = Math.round((today.topLoad - before.topLoad) * 100) / 100
    if (diff > 0) return { trend: 'subiu', text: `+${formatKg(diff)} na carga máxima` }
    if (diff < 0) return { trend: 'desceu', text: `${formatKg(-diff)} a menos na carga máxima` }
    return { trend: 'igual', text: 'Mesma carga máxima da semana passada' }
  }
  const diff = today.reps - before.reps
  if (diff > 0)
    return { trend: 'subiu', text: `+${diff} ${diff === 1 ? 'repetição' : 'repetições'} no total` }
  if (diff < 0)
    return {
      trend: 'desceu',
      text: `${-diff} ${diff === -1 ? 'repetição' : 'repetições'} a menos no total`,
    }
  return { trend: 'igual', text: 'Mesmo total de repetições da semana passada' }
}

/** "3 séries · até 40 kg · 1.200 kg de volume" (sem carga: "3 séries · 36 repetições"). */
export function statsLabel(s: SessionStats): string {
  const sets = `${s.sets} ${s.sets === 1 ? 'série' : 'séries'}`
  if (s.topLoad === null) return `${sets} · ${s.reps} ${s.reps === 1 ? 'repetição' : 'repetições'}`
  return `${sets} · até ${formatKg(s.topLoad)} · ${formatKg(s.volume)} de volume`
}
