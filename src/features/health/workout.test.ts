import type { WorkoutExercise, WorkoutSet } from '../../lib/db'
import {
  compareSessions,
  exercisesOfDay,
  formatKg,
  parseLoad,
  previousSession,
  sessionStats,
  setLabel,
  setsOfDay,
  statsLabel,
  targetLabel,
  workoutRange,
} from './workout'

// Quarta-feira.
const TODAY = '2026-12-30'

function exercise(overrides: Partial<WorkoutExercise> = {}): WorkoutExercise {
  return {
    id: 'e1',
    user_id: 'u',
    weekday: 2,
    name: 'Agachamento',
    target_sets: 3,
    target_reps: '8 a 12',
    notes: null,
    position: 0,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

let seq = 0
function set(overrides: Partial<WorkoutSet> = {}): WorkoutSet {
  seq++
  return {
    id: `s${seq}`,
    user_id: 'u',
    exercise_id: 'e1',
    exercise_name: 'Agachamento',
    done_on: TODAY,
    reps: 10,
    load_kg: 40,
    created_at: `2026-12-01T00:00:${String(seq).padStart(2, '0')}Z`,
    ...overrides,
  }
}

describe('treino', () => {
  it('exercícios do dia na ordem do plano', () => {
    const list = exercisesOfDay(
      [
        exercise({ id: 'a', name: 'Supino', position: 1 }),
        exercise({ id: 'b', name: 'Remada', weekday: 0 }),
        exercise({ id: 'c', name: 'Agachamento', position: 0 }),
      ],
      2,
    )
    expect(list.map((e) => e.name)).toEqual(['Agachamento', 'Supino'])
  })

  it('formata a meta, as séries e o peso', () => {
    expect(targetLabel(exercise())).toBe('3 × 8 a 12')
    expect(targetLabel(exercise({ target_reps: null }))).toBe('3 séries')
    expect(targetLabel(exercise({ target_sets: null, target_reps: '15' }))).toBe('15 repetições')
    expect(targetLabel(exercise({ target_sets: null, target_reps: null }))).toBeNull()
    expect(formatKg(42.5)).toBe('42,5 kg')
    expect(formatKg(1200)).toBe('1.200 kg')
    expect(setLabel({ reps: 10, load_kg: 42.5 })).toBe('10 × 42,5 kg')
    expect(setLabel({ reps: 1, load_kg: null })).toBe('1 repetição')
  })

  it('lê a carga digitada', () => {
    expect(parseLoad('42,5')).toBe(42.5)
    expect(parseLoad('40 kg')).toBe(40)
    expect(parseLoad('')).toBeNull()
    expect(parseLoad('abc')).toBeUndefined()
    expect(parseLoad('3000')).toBeUndefined()
  })

  it('séries do exercício pela ligação ou, sem ela, pelo nome', () => {
    const e = exercise()
    const list = setsOfDay(
      [
        set({ reps: 8 }),
        set({ exercise_id: null, exercise_name: ' agachamento ', reps: 6 }),
        set({ exercise_id: 'outro', reps: 99 }),
        set({ done_on: '2026-12-29', reps: 99 }),
      ],
      e,
      TODAY,
    )
    expect(list.map((s) => s.reps)).toEqual([8, 6])
  })

  it('resumo da sessão: séries, repetições, carga máxima e volume', () => {
    const stats = sessionStats([
      set({ reps: 10, load_kg: 40 }),
      set({ reps: 8, load_kg: 42.5 }),
      set({ reps: 12, load_kg: null }),
    ])
    expect(stats).toEqual({ sets: 3, reps: 30, topLoad: 42.5, volume: 740 })
    expect(statsLabel(stats)).toBe('3 séries · até 42,5 kg · 740 kg de volume')
    expect(statsLabel(sessionStats([set({ load_kg: null })]))).toBe('1 série · 10 repetições')
  })

  it('busca da segunda passada até o domingo desta semana', () => {
    expect(workoutRange(TODAY)).toEqual({ from: '2026-12-21', to: '2027-01-03' })
  })

  it('pega o último dia em que o exercício foi feito na semana passada', () => {
    const before = previousSession(
      [
        set({ done_on: '2026-12-21', reps: 10, load_kg: 35 }),
        set({ done_on: '2026-12-23', reps: 10, load_kg: 40 }),
        set({ done_on: '2026-12-23', reps: 8, load_kg: 40 }),
        // Desta semana e de duas semanas atrás: não contam.
        set({ done_on: '2026-12-28', load_kg: 99 }),
        set({ done_on: '2026-12-20', load_kg: 99 }),
      ],
      exercise(),
      TODAY,
    )
    expect(before?.day).toBe('2026-12-23')
    expect(before?.stats).toMatchObject({ sets: 2, reps: 18, topLoad: 40 })
    expect(previousSession([set()], exercise(), TODAY)).toBeNull()
  })

  it('compara com a semana passada pela carga e, sem carga, pelas repetições', () => {
    const before = sessionStats([set({ load_kg: 40 })])
    expect(compareSessions(sessionStats([]), before)).toBeNull()
    expect(compareSessions(sessionStats([set({ load_kg: 42.5 })]), before)).toEqual({
      trend: 'subiu',
      text: '+2,5 kg na carga máxima',
    })
    expect(compareSessions(sessionStats([set({ load_kg: 40 })]), before)?.trend).toBe('igual')
    expect(compareSessions(sessionStats([set({ load_kg: 37.5 })]), before)).toEqual({
      trend: 'desceu',
      text: '2,5 kg a menos na carga máxima',
    })

    const planks = sessionStats([set({ load_kg: null, reps: 30 })])
    expect(compareSessions(sessionStats([set({ load_kg: null, reps: 31 })]), planks)).toEqual({
      trend: 'subiu',
      text: '+1 repetição no total',
    })
    expect(compareSessions(sessionStats([set({ load_kg: null, reps: 25 })]), planks)?.text).toBe(
      '5 repetições a menos no total',
    )
  })
})
