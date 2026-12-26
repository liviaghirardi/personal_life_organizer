/**
 * Contas da dieta: refeições do dia, água e a semana.
 */
import { addDays, type ISODate, startOfWeek, todayISO, weekdayIndex } from '../../lib/dates'
import type { DietSettings, Meal, MealCheck, WaterDay } from '../../lib/db'

/** Valores padrão, os mesmos do banco, enquanto a pessoa não ajusta. */
export const DEFAULT_WATER_GOAL_ML = 2000
export const DEFAULT_GLASS_ML = 250

export function waterSettings(settings: DietSettings | null | undefined) {
  return {
    goalMl: settings?.water_goal_ml ?? DEFAULT_WATER_GOAL_ML,
    glassMl: settings?.glass_ml ?? DEFAULT_GLASS_ML,
  }
}

/** "07:30:00" → "07:30". */
export const formatTime = (time: string) => time.slice(0, 5)

/** 750 → "750 ml"; 1500 → "1,5 L"; 2000 → "2 L". */
export function formatWater(ml: number): string {
  if (ml < 1000) return `${ml} ml`
  const liters = (ml / 1000)
    .toFixed(2)
    .replace(/\.?0+$/, '')
    .replace('.', ',')
  return `${liters} L`
}

export type DayMeal = { meal: Meal; done: boolean }

/** Plano do dia em ordem de horário, com o que já foi feito. */
export function mealsOfDay(meals: Meal[], checks: MealCheck[], day: ISODate): DayMeal[] {
  const done = new Set(checks.filter((c) => c.day === day).map((c) => c.meal_id))
  return [...meals]
    .sort((a, b) => a.at_time.localeCompare(b.at_time) || a.name.localeCompare(b.name, 'pt-BR'))
    .map((meal) => ({ meal, done: done.has(meal.id) }))
}

export const WEEKDAY_SHORT = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']

export type HistoryDay = {
  day: ISODate
  label: string
  future: boolean
  /** Refeições marcadas no dia (das que ainda estão no plano). */
  mealsDone: number
  /** Refeições do plano que já existiam no dia. */
  mealsPlanned: number
  waterMl: number
  /** A meta que valia no dia; hoje e nos dias sem registro, a meta atual. */
  waterGoalMl: number
}

/** Segunda a domingo da semana de hoje. */
export function weekBounds(today: ISODate): { from: ISODate; to: ISODate } {
  const from = startOfWeek(today)
  return { from, to: addDays(from, 6) }
}

/**
 * A semana de segunda a domingo: quantas refeições foram feitas e quanta água,
 * dia a dia. Dias depois de hoje aparecem vazios.
 */
export function weekHistory(
  meals: Meal[],
  checks: MealCheck[],
  water: WaterDay[],
  today: ISODate,
  goalMl: number,
): HistoryDay[] {
  // Dia (no fuso do aparelho) em que cada refeição entrou no plano.
  const since = new Map(meals.map((m) => [m.id, todayISO(new Date(m.created_at))]))
  const { from } = weekBounds(today)
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(from, i)
    const w = water.find((x) => x.day === day)
    return {
      day,
      label: WEEKDAY_SHORT[weekdayIndex(day)],
      future: day > today,
      mealsDone: checks.filter((c) => c.day === day && since.has(c.meal_id)).length,
      mealsPlanned: meals.filter((m) => since.get(m.id)! <= day).length,
      waterMl: w?.ml ?? 0,
      waterGoalMl: day >= today || !w ? goalMl : w.goal_ml,
    }
  })
}

/** Resumo da semana até hoje: dias que bateram a meta de água e refeições feitas. */
export function weekSummary(history: HistoryDay[]) {
  const past = history.filter((d) => !d.future)
  return {
    days: past.length,
    waterGoalDays: past.filter((d) => d.waterMl >= d.waterGoalMl).length,
    mealsDone: past.reduce((n, d) => n + d.mealsDone, 0),
    mealsPlanned: past.reduce((n, d) => n + d.mealsPlanned, 0),
  }
}
