import type { Meal, MealCheck, WaterDay } from '../../lib/db'
import {
  formatTime,
  formatWater,
  mealsOfDay,
  waterSettings,
  weekBounds,
  weekHistory,
  weekSummary,
} from './diet'

// Quarta-feira.
const TODAY = '2026-12-30'

function meal(overrides: Partial<Meal> = {}): Meal {
  return {
    id: 'm1',
    user_id: 'u',
    name: 'Almoço',
    at_time: '12:30:00',
    notes: null,
    created_at: '2026-12-01T12:00:00Z',
    updated_at: '2026-12-01T12:00:00Z',
    ...overrides,
  }
}

const check = (meal_id: string, day: string): MealCheck => ({
  meal_id,
  day,
  user_id: 'u',
  created_at: `${day}T12:00:00Z`,
})

const water = (day: string, ml: number, goal_ml = 2000): WaterDay => ({
  user_id: 'u',
  day,
  ml,
  goal_ml,
  updated_at: `${day}T12:00:00Z`,
})

describe('dieta', () => {
  it('formata horário e água', () => {
    expect(formatTime('07:30:00')).toBe('07:30')
    expect(formatWater(750)).toBe('750 ml')
    expect(formatWater(1000)).toBe('1 L')
    expect(formatWater(1500)).toBe('1,5 L')
    expect(formatWater(1250)).toBe('1,25 L')
    expect(formatWater(0)).toBe('0 ml')
  })

  it('usa a meta e o copo padrão sem preferências salvas', () => {
    expect(waterSettings(null)).toEqual({ goalMl: 2000, glassMl: 250 })
    expect(
      waterSettings({ user_id: 'u', water_goal_ml: 2500, glass_ml: 300, updated_at: '' }),
    ).toEqual({ goalMl: 2500, glassMl: 300 })
  })

  it('ordena as refeições pelo horário e marca as feitas no dia', () => {
    const day = mealsOfDay(
      [
        meal({ id: 'm2', name: 'Jantar', at_time: '19:00:00' }),
        meal({ id: 'm1', name: 'Café', at_time: '07:30:00' }),
        meal({ id: 'm3', name: 'Almoço', at_time: '12:30:00' }),
      ],
      [check('m1', TODAY), check('m3', '2026-12-29')],
      TODAY,
    )
    expect(day.map((d) => [d.meal.name, d.done])).toEqual([
      ['Café', true],
      ['Almoço', false],
      ['Jantar', false],
    ])
  })

  it('semana de segunda a domingo', () => {
    expect(weekBounds(TODAY)).toEqual({ from: '2026-12-28', to: '2027-01-03' })
  })

  it('histórico da semana: refeições feitas, água e dias que ainda não chegaram', () => {
    const meals = [
      meal({ id: 'm1' }),
      // Entrou no plano na terça: não conta na segunda.
      meal({ id: 'm2', name: 'Lanche', created_at: '2026-12-29T15:00:00' }),
    ]
    const history = weekHistory(
      meals,
      [check('m1', '2026-12-28'), check('m1', '2026-12-29'), check('m2', '2026-12-29')],
      [water('2026-12-28', 2250, 2000), water('2026-12-29', 1000, 1500), water(TODAY, 500, 1500)],
      TODAY,
      2500,
    )
    expect(history.map((d) => d.label)).toEqual(['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'])
    expect(history[0]).toMatchObject({
      mealsDone: 1,
      mealsPlanned: 1,
      waterMl: 2250,
      waterGoalMl: 2000,
    })
    expect(history[1]).toMatchObject({
      mealsDone: 2,
      mealsPlanned: 2,
      waterMl: 1000,
      waterGoalMl: 1500,
    })
    // Hoje vale a meta atual, mesmo que tenha mudado depois do último copo.
    expect(history[2]).toMatchObject({ future: false, waterMl: 500, waterGoalMl: 2500 })
    expect(history[3]).toMatchObject({ future: true, waterMl: 0 })

    expect(weekSummary(history)).toEqual({
      days: 3,
      waterGoalDays: 1,
      mealsDone: 3,
      mealsPlanned: 5,
    })
  })
})
