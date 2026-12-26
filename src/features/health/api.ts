import type { ISODate } from '../../lib/dates'
import type {
  Appointment,
  AppointmentChanges,
  DietSettings,
  Doctor,
  DoctorChanges,
  DoctorWithAppointments,
  Meal,
  MealChanges,
  MealCheck,
  NewAppointment,
  NewDoctor,
  NewMeal,
  NewSkincareProduct,
  NewSkincareStep,
  NewWorkoutExercise,
  NewWorkoutSet,
  SkincareCheck,
  SkincareProduct,
  SkincareProductChanges,
  SkincareStep,
  SkincareStepChanges,
  WaterDay,
  WorkoutExercise,
  WorkoutExerciseChanges,
  WorkoutSet,
} from '../../lib/db'
import { insertOnce } from '../../lib/offline/actions'
import { supabase } from '../../lib/supabase'

export async function fetchMeals(): Promise<Meal[]> {
  const { data, error } = await supabase.from('meals').select('*').order('at_time').order('name')
  if (error) throw error
  return data
}

export async function createMeal(values: NewMeal): Promise<Meal> {
  const { data, error } = await supabase.from('meals').insert(values).select().single()
  if (error) throw error
  return data
}

export async function updateMeal(id: string, changes: MealChanges): Promise<void> {
  const { error } = await supabase.from('meals').update(changes).eq('id', id)
  if (error) throw error
}

/** Exclui a refeição do plano e as marcações dela. */
export async function deleteMeal(id: string): Promise<void> {
  const { error } = await supabase.from('meals').delete().eq('id', id)
  if (error) throw error
}

export async function fetchMealChecks(from: ISODate, to: ISODate): Promise<MealCheck[]> {
  const { data, error } = await supabase
    .from('meal_checks')
    .select('*')
    .gte('day', from)
    .lte('day', to)
  if (error) throw error
  return data
}

export async function checkMeal(mealId: string, day: ISODate): Promise<void> {
  // Marcar de novo (outra aba já marcou) não é erro.
  const { error } = await supabase
    .from('meal_checks')
    .upsert({ meal_id: mealId, day }, { onConflict: 'meal_id,day', ignoreDuplicates: true })
  if (error) throw error
}

export async function uncheckMeal(mealId: string, day: ISODate): Promise<void> {
  const { error } = await supabase.from('meal_checks').delete().eq('meal_id', mealId).eq('day', day)
  if (error) throw error
}

export async function fetchDietSettings(): Promise<DietSettings | null> {
  const { data, error } = await supabase.from('diet_settings').select('*').maybeSingle()
  if (error) throw error
  return data
}

export async function saveDietSettings(values: {
  water_goal_ml: number
  glass_ml: number
}): Promise<void> {
  // user_id vem do default auth.uid(); a linha é uma só por pessoa.
  const { error } = await supabase.from('diet_settings').upsert(values, { onConflict: 'user_id' })
  if (error) throw error
}

export async function fetchWaterDays(from: ISODate, to: ISODate): Promise<WaterDay[]> {
  const { data, error } = await supabase
    .from('water_days')
    .select('*')
    .gte('day', from)
    .lte('day', to)
  if (error) throw error
  return data
}

/** Soma (ou tira, com valor negativo) água no dia; o banco não deixa ficar abaixo de zero. */
export async function addWater(day: ISODate, deltaMl: number): Promise<WaterDay> {
  const { data, error } = await supabase.rpc('add_water', { p_day: day, p_delta_ml: deltaMl })
  if (error) throw error
  return data
}

// ------------------------------------------------------------------- treino

export async function fetchWorkoutExercises(): Promise<WorkoutExercise[]> {
  const { data, error } = await supabase
    .from('workout_exercises')
    .select('*')
    .order('weekday')
    .order('position')
    .order('name')
  if (error) throw error
  return data
}

export async function createWorkoutExercise(values: NewWorkoutExercise): Promise<WorkoutExercise> {
  const { data, error } = await supabase.from('workout_exercises').insert(values).select().single()
  if (error) throw error
  return data
}

export async function updateWorkoutExercise(
  id: string,
  changes: WorkoutExerciseChanges,
): Promise<void> {
  const { error } = await supabase.from('workout_exercises').update(changes).eq('id', id)
  if (error) throw error
}

/** Tira o exercício do plano; as séries ficam no histórico. */
export async function deleteWorkoutExercise(id: string): Promise<void> {
  const { error } = await supabase.from('workout_exercises').delete().eq('id', id)
  if (error) throw error
}

export async function fetchWorkoutSets(from: ISODate, to: ISODate): Promise<WorkoutSet[]> {
  const { data, error } = await supabase
    .from('workout_sets')
    .select('*')
    .gte('done_on', from)
    .lte('done_on', to)
    .order('done_on')
    .order('created_at')
  if (error) throw error
  return data
}

export async function createWorkoutSet(values: NewWorkoutSet): Promise<WorkoutSet> {
  const { id } = values
  return insertOnce(
    supabase.from('workout_sets').insert(values).select().single(),
    id ? () => supabase.from('workout_sets').select('*').eq('id', id).single() : null,
  )
}

export async function deleteWorkoutSet(id: string): Promise<void> {
  const { error } = await supabase.from('workout_sets').delete().eq('id', id)
  if (error) throw error
}

// ------------------------------------------------------------------- médicos

export async function fetchDoctors(): Promise<DoctorWithAppointments[]> {
  const { data, error } = await supabase
    .from('doctors')
    .select('*, appointments(*)')
    .order('specialty')
  if (error) throw error
  return data
}

export async function createDoctor(values: NewDoctor): Promise<Doctor> {
  const { data, error } = await supabase.from('doctors').insert(values).select().single()
  if (error) throw error
  return data
}

export async function updateDoctor(id: string, changes: DoctorChanges): Promise<void> {
  const { error } = await supabase.from('doctors').update(changes).eq('id', id)
  if (error) throw error
}

/** Exclui a especialidade, as consultas e os itens delas na agenda. */
export async function deleteDoctor(id: string): Promise<void> {
  const { error } = await supabase.from('doctors').delete().eq('id', id)
  if (error) throw error
}

export async function createAppointment(values: NewAppointment): Promise<Appointment> {
  const { data, error } = await supabase.from('appointments').insert(values).select().single()
  if (error) throw error
  return data
}

export async function updateAppointment(id: string, changes: AppointmentChanges): Promise<void> {
  const { error } = await supabase.from('appointments').update(changes).eq('id', id)
  if (error) throw error
}

export async function deleteAppointment(id: string): Promise<void> {
  const { error } = await supabase.from('appointments').delete().eq('id', id)
  if (error) throw error
}

// ------------------------------------------------------------------- skincare

export async function fetchSkincareProducts(): Promise<SkincareProduct[]> {
  const { data, error } = await supabase.from('skincare_products').select('*').order('name')
  if (error) throw error
  return data
}

export async function createSkincareProduct(values: NewSkincareProduct): Promise<SkincareProduct> {
  const { data, error } = await supabase.from('skincare_products').insert(values).select().single()
  if (error) throw error
  return data
}

export async function updateSkincareProduct(
  id: string,
  changes: SkincareProductChanges,
): Promise<void> {
  const { error } = await supabase.from('skincare_products').update(changes).eq('id', id)
  if (error) throw error
}

/** Exclui o produto; os passos e a lista de compras ficam, sem a ligação. */
export async function deleteSkincareProduct(id: string): Promise<void> {
  const { error } = await supabase.from('skincare_products').delete().eq('id', id)
  if (error) throw error
}

export async function fetchSkincareSteps(): Promise<SkincareStep[]> {
  const { data, error } = await supabase
    .from('skincare_steps')
    .select('*')
    .order('routine')
    .order('position')
  if (error) throw error
  return data
}

export async function createSkincareStep(values: NewSkincareStep): Promise<SkincareStep> {
  const { data, error } = await supabase.from('skincare_steps').insert(values).select().single()
  if (error) throw error
  return data
}

export async function updateSkincareStep(id: string, changes: SkincareStepChanges): Promise<void> {
  const { error } = await supabase.from('skincare_steps').update(changes).eq('id', id)
  if (error) throw error
}

export async function deleteSkincareStep(id: string): Promise<void> {
  const { error } = await supabase.from('skincare_steps').delete().eq('id', id)
  if (error) throw error
}

export async function fetchSkincareChecks(day: ISODate): Promise<SkincareCheck[]> {
  const { data, error } = await supabase.from('skincare_checks').select('*').eq('day', day)
  if (error) throw error
  return data
}

export async function checkSkincareStep(stepId: string, day: ISODate): Promise<void> {
  const { error } = await supabase
    .from('skincare_checks')
    .upsert({ step_id: stepId, day }, { onConflict: 'step_id,day', ignoreDuplicates: true })
  if (error) throw error
}

export async function uncheckSkincareStep(stepId: string, day: ISODate): Promise<void> {
  const { error } = await supabase
    .from('skincare_checks')
    .delete()
    .eq('step_id', stepId)
    .eq('day', day)
  if (error) throw error
}
