import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ISODate } from '../../lib/dates'
import type {
  AppointmentChanges,
  DoctorChanges,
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
  SkincareProductChanges,
  SkincareStepChanges,
  WaterDay,
  WorkoutExerciseChanges,
} from '../../lib/db'
import { itemKeys } from '../items/hooks'
import * as api from './api'

export const dietKeys = {
  all: ['diet'] as const,
  meals: ['diet', 'meals'] as const,
  settings: ['diet', 'settings'] as const,
  checks: (from: ISODate) => ['diet', 'checks', from] as const,
  water: (from: ISODate) => ['diet', 'water', from] as const,
}

export function useMeals() {
  return useQuery({ queryKey: dietKeys.meals, queryFn: api.fetchMeals })
}

export function useDietSettings() {
  return useQuery({ queryKey: dietKeys.settings, queryFn: api.fetchDietSettings })
}

/** Marcações da semana (de segunda a domingo). */
export function useMealChecks(from: ISODate, to: ISODate) {
  return useQuery({
    queryKey: dietKeys.checks(from),
    queryFn: () => api.fetchMealChecks(from, to),
  })
}

/** Água da semana (de segunda a domingo). */
export function useWaterDays(from: ISODate, to: ISODate) {
  return useQuery({
    queryKey: dietKeys.water(from),
    queryFn: () => api.fetchWaterDays(from, to),
  })
}

function useDietMutation<T, R>(fn: (vars: T) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: dietKeys.all }),
  })
}

export function useCreateMeal() {
  return useDietMutation((values: NewMeal) => api.createMeal(values))
}

export function useUpdateMeal() {
  return useDietMutation(({ id, changes }: { id: string; changes: MealChanges }) =>
    api.updateMeal(id, changes),
  )
}

export function useDeleteMeal() {
  return useDietMutation((id: string) => api.deleteMeal(id))
}

export function useSaveDietSettings() {
  return useDietMutation((values: { water_goal_ml: number; glass_ml: number }) =>
    api.saveDietSettings(values),
  )
}

type CheckVars = { mealId: string; day: ISODate; done: boolean }

/** Marca ou desmarca na hora; se o banco recusar, volta como estava. */
export function useToggleMeal(weekFrom: ISODate) {
  const qc = useQueryClient()
  const key = dietKeys.checks(weekFrom)
  return useMutation({
    mutationFn: ({ mealId, day, done }: CheckVars) =>
      done ? api.checkMeal(mealId, day) : api.uncheckMeal(mealId, day),
    onMutate: async ({ mealId, day, done }: CheckVars) => {
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<MealCheck[]>(key)
      qc.setQueryData<MealCheck[]>(key, (list = []) =>
        done
          ? [
              ...list.filter((c) => !(c.meal_id === mealId && c.day === day)),
              { meal_id: mealId, day, user_id: '', created_at: new Date().toISOString() },
            ]
          : list.filter((c) => !(c.meal_id === mealId && c.day === day)),
      )
      return { previous }
    },
    onError: (_err, _vars, ctx) => qc.setQueryData(key, ctx?.previous),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  })
}

type WaterVars = { day: ISODate; deltaMl: number; goalMl: number }

/**
 * Soma água na hora, sem esperar o banco; cada toque chama add_water, que
 * soma no banco, então tocar rápido várias vezes não perde nenhum copo.
 */
export function useAddWater(weekFrom: ISODate) {
  const qc = useQueryClient()
  const key = dietKeys.water(weekFrom)
  return useMutation({
    mutationFn: ({ day, deltaMl }: WaterVars) => api.addWater(day, deltaMl),
    onMutate: async ({ day, deltaMl, goalMl }: WaterVars) => {
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<WaterDay[]>(key)
      qc.setQueryData<WaterDay[]>(key, (list = []) => {
        const current = list.find((w) => w.day === day)
        const ml = Math.max(0, Math.min(20000, (current?.ml ?? 0) + deltaMl))
        const row: WaterDay = {
          user_id: current?.user_id ?? '',
          day,
          ml,
          goal_ml: goalMl,
          updated_at: new Date().toISOString(),
        }
        return [...list.filter((w) => w.day !== day), row]
      })
      return { previous }
    },
    onError: (_err, _vars, ctx) => qc.setQueryData(key, ctx?.previous),
    onSettled: () => {
      // Só recarrega quando o último toque terminar, para a conta não pular.
      if (qc.isMutating({ mutationKey: ['diet', 'add-water'] }) <= 1)
        void qc.invalidateQueries({ queryKey: key })
    },
    mutationKey: ['diet', 'add-water'],
  })
}

// ------------------------------------------------------------------- treino

export const workoutKeys = {
  all: ['workout'] as const,
  exercises: ['workout', 'exercises'] as const,
  sets: (from: ISODate) => ['workout', 'sets', from] as const,
}

export function useWorkoutExercises() {
  return useQuery({ queryKey: workoutKeys.exercises, queryFn: api.fetchWorkoutExercises })
}

/** Séries da semana passada e desta (de `from` a `to`). */
export function useWorkoutSets(from: ISODate, to: ISODate) {
  return useQuery({
    queryKey: workoutKeys.sets(from),
    queryFn: () => api.fetchWorkoutSets(from, to),
  })
}

function useWorkoutMutation<T, R>(fn: (vars: T) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: workoutKeys.all }),
  })
}

export function useCreateWorkoutExercise() {
  return useWorkoutMutation((values: NewWorkoutExercise) => api.createWorkoutExercise(values))
}

export function useUpdateWorkoutExercise() {
  return useWorkoutMutation(({ id, changes }: { id: string; changes: WorkoutExerciseChanges }) =>
    api.updateWorkoutExercise(id, changes),
  )
}

export function useDeleteWorkoutExercise() {
  return useWorkoutMutation((id: string) => api.deleteWorkoutExercise(id))
}

export function useCreateWorkoutSet() {
  return useWorkoutMutation((values: NewWorkoutSet) => api.createWorkoutSet(values))
}

export function useDeleteWorkoutSet() {
  return useWorkoutMutation((id: string) => api.deleteWorkoutSet(id))
}

// ------------------------------------------------------------------- médicos

export const doctorKeys = { all: ['doctors'] as const }

export function useDoctors() {
  return useQuery({ queryKey: doctorKeys.all, queryFn: api.fetchDoctors })
}

/** Consultas e retornos viram itens da agenda: ela também recarrega. */
function useDoctorMutation<T, R>(fn: (vars: T) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: doctorKeys.all }),
        qc.invalidateQueries({ queryKey: itemKeys.all }),
        qc.invalidateQueries({ queryKey: itemKeys.completionsAll }),
      ]),
  })
}

export function useCreateDoctor() {
  return useDoctorMutation((values: NewDoctor) => api.createDoctor(values))
}

export function useUpdateDoctor() {
  return useDoctorMutation(({ id, changes }: { id: string; changes: DoctorChanges }) =>
    api.updateDoctor(id, changes),
  )
}

export function useDeleteDoctor() {
  return useDoctorMutation((id: string) => api.deleteDoctor(id))
}

export function useCreateAppointment() {
  return useDoctorMutation((values: NewAppointment) => api.createAppointment(values))
}

export function useUpdateAppointment() {
  return useDoctorMutation(({ id, changes }: { id: string; changes: AppointmentChanges }) =>
    api.updateAppointment(id, changes),
  )
}

export function useDeleteAppointment() {
  return useDoctorMutation((id: string) => api.deleteAppointment(id))
}

// ------------------------------------------------------------------- skincare

export const skincareKeys = {
  all: ['skincare'] as const,
  products: ['skincare', 'products'] as const,
  steps: ['skincare', 'steps'] as const,
  checks: (day: ISODate) => ['skincare', 'checks', day] as const,
}

export function useSkincareProducts() {
  return useQuery({ queryKey: skincareKeys.products, queryFn: api.fetchSkincareProducts })
}

export function useSkincareSteps() {
  return useQuery({ queryKey: skincareKeys.steps, queryFn: api.fetchSkincareSteps })
}

export function useSkincareChecks(day: ISODate) {
  return useQuery({
    queryKey: skincareKeys.checks(day),
    queryFn: () => api.fetchSkincareChecks(day),
  })
}

function useSkincareMutation<T, R>(fn: (vars: T) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    // Excluir um produto tira a ligação na lista de compras.
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: skincareKeys.all }),
        qc.invalidateQueries({ queryKey: ['shopping'] }),
      ]),
  })
}

export function useCreateSkincareProduct() {
  return useSkincareMutation((values: NewSkincareProduct) => api.createSkincareProduct(values))
}

export function useUpdateSkincareProduct() {
  return useSkincareMutation(({ id, changes }: { id: string; changes: SkincareProductChanges }) =>
    api.updateSkincareProduct(id, changes),
  )
}

export function useDeleteSkincareProduct() {
  return useSkincareMutation((id: string) => api.deleteSkincareProduct(id))
}

export function useCreateSkincareStep() {
  return useSkincareMutation((values: NewSkincareStep) => api.createSkincareStep(values))
}

export function useUpdateSkincareStep() {
  return useSkincareMutation(({ id, changes }: { id: string; changes: SkincareStepChanges }) =>
    api.updateSkincareStep(id, changes),
  )
}

export function useDeleteSkincareStep() {
  return useSkincareMutation((id: string) => api.deleteSkincareStep(id))
}

type SkincareCheckVars = { stepId: string; day: ISODate; done: boolean }

/** Marca ou desmarca na hora; se o banco recusar, volta como estava. */
export function useToggleSkincareStep(day: ISODate) {
  const qc = useQueryClient()
  const key = skincareKeys.checks(day)
  return useMutation({
    mutationFn: ({ stepId, day, done }: SkincareCheckVars) =>
      done ? api.checkSkincareStep(stepId, day) : api.uncheckSkincareStep(stepId, day),
    onMutate: async ({ stepId, day, done }: SkincareCheckVars) => {
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<SkincareCheck[]>(key)
      qc.setQueryData<SkincareCheck[]>(key, (list = []) => {
        const rest = list.filter((c) => c.step_id !== stepId)
        return done
          ? [...rest, { step_id: stepId, day, user_id: '', created_at: new Date().toISOString() }]
          : rest
      })
      return { previous }
    },
    onError: (_err, _vars, ctx) => qc.setQueryData(key, ctx?.previous),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  })
}
