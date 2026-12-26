import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ISODate, startOfWeek, todayISO } from '../../lib/dates'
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
  WorkoutSet,
} from '../../lib/db'
import { itemKeys } from '../items/hooks'
import { newId, OFFLINE_KEY, offlineAction, useOfflineAction } from '../../lib/offline/actions'
import { offlineSeed } from '../../lib/offline/seed'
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
  const qc = useQueryClient()
  return useQuery({
    queryKey: dietKeys.checks(from),
    queryFn: () => api.fetchMealChecks(from, to),
    ...offlineSeed<MealCheck>(
      qc,
      ['diet', 'checks'],
      (c) => c.day >= from && c.day <= to,
      (c) => `${c.meal_id} ${c.day}`,
    ),
  })
}

/** Água da semana (de segunda a domingo). */
export function useWaterDays(from: ISODate, to: ISODate) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: dietKeys.water(from),
    queryFn: () => api.fetchWaterDays(from, to),
    ...offlineSeed<WaterDay>(
      qc,
      ['diet', 'water'],
      (w) => w.day >= from && w.day <= to,
      (w) => w.day,
    ),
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

const toggleMeal = offlineAction('diet.meal', {
  run: ({ mealId, day, done }: CheckVars) =>
    done ? api.checkMeal(mealId, day) : api.uncheckMeal(mealId, day),
  label: () => 'marcar uma refeição',
  onMutate: async ({ mealId, day, done }, { client: qc }) => {
    const key = dietKeys.checks(startOfWeek(day))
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
  onError: (_err, { day }, ctx, { client }) =>
    client.setQueryData(dietKeys.checks(startOfWeek(day)), ctx?.previous),
  onSettled: (_data, _err, { day }, _ctx, { client }) =>
    client.invalidateQueries({ queryKey: dietKeys.checks(startOfWeek(day)) }),
})

/** Marca ou desmarca na hora; se o banco recusar, volta como estava. */
export function useToggleMeal() {
  return useOfflineAction(toggleMeal)
}

type WaterVars = { day: ISODate; deltaMl: number; goalMl: number }

const addWater = offlineAction('diet.water', {
  run: ({ day, deltaMl }: WaterVars) => api.addWater(day, deltaMl),
  label: () => 'um registro de água',
  repeatable: false,
  onMutate: async ({ day, deltaMl, goalMl }, { client: qc }) => {
    const key = dietKeys.water(startOfWeek(day))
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
  onError: (_err, { day }, ctx, { client }) =>
    client.setQueryData(dietKeys.water(startOfWeek(day)), ctx?.previous),
  onSettled: (_data, _err, { day }, _ctx, { client }) => {
    // Só recarrega quando o último toque terminar, para a conta não pular.
    if (client.isMutating({ mutationKey: [OFFLINE_KEY, 'diet.water'] }) <= 1)
      void client.invalidateQueries({ queryKey: dietKeys.water(startOfWeek(day)) })
  },
})

/**
 * Soma água na hora, sem esperar o banco; cada toque chama add_water, que
 * soma no banco, então tocar rápido várias vezes não perde nenhum copo.
 */
export function useAddWater() {
  return useOfflineAction(addWater)
}

// ------------------------------------------------------------------- treino

export const workoutKeys = {
  all: ['workout'] as const,
  exercises: ['workout', 'exercises'] as const,
  setsAll: ['workout', 'sets'] as const,
  sets: (from: ISODate) => ['workout', 'sets', from] as const,
}

export function useWorkoutExercises() {
  return useQuery({ queryKey: workoutKeys.exercises, queryFn: api.fetchWorkoutExercises })
}

/** Séries da semana passada e desta (de `from` a `to`). */
export function useWorkoutSets(from: ISODate, to: ISODate) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: workoutKeys.sets(from),
    queryFn: () => api.fetchWorkoutSets(from, to),
    ...offlineSeed<WorkoutSet>(
      qc,
      workoutKeys.setsAll,
      (s) => s.done_on >= from && s.done_on <= to,
      (s) => s.id,
    ),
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

type SetLists = [readonly unknown[], WorkoutSet[] | undefined][]

async function patchSets(
  qc: QueryClient,
  patch: (list: WorkoutSet[], from: ISODate) => WorkoutSet[],
): Promise<SetLists> {
  await qc.cancelQueries({ queryKey: workoutKeys.setsAll })
  const before = qc.getQueriesData<WorkoutSet[]>({ queryKey: workoutKeys.setsAll })
  for (const [key, list] of before)
    if (list) qc.setQueryData<WorkoutSet[]>(key, patch(list, key[2] as ISODate))
  return before
}

const createSet = offlineAction('workout.set', {
  run: (values: NewWorkoutSet) => api.createWorkoutSet(values),
  label: (values) => `uma série de ${values.exercise_name}`,
  onMutate: (values, { client }) => {
    const added: WorkoutSet = {
      id: values.id ?? newId(),
      user_id: '',
      exercise_id: values.exercise_id ?? null,
      exercise_name: values.exercise_name,
      done_on: values.done_on ?? todayISO(),
      reps: values.reps,
      load_kg: values.load_kg ?? null,
      created_at: new Date().toISOString(),
    }
    return patchSets(client, (list, from) => (added.done_on >= from ? [...list, added] : list))
  },
  onError: (_err, _vars, before, { client }) =>
    before?.forEach(([key, list]) => client.setQueryData(key, list)),
  onSettled: (_data, _err, _vars, _ctx, { client }) =>
    client.invalidateQueries({ queryKey: workoutKeys.all }),
})

export function useCreateWorkoutSet() {
  const action = useOfflineAction(createSet)
  return {
    ...action,
    mutateAsync: (values: NewWorkoutSet) => action.mutateAsync({ id: newId(), ...values }),
  }
}

const deleteSet = offlineAction('workout.delete-set', {
  run: (id: string) => api.deleteWorkoutSet(id),
  label: () => 'a exclusão de uma série',
  onMutate: (id, { client }) => patchSets(client, (list) => list.filter((s) => s.id !== id)),
  onError: (_err, _vars, before, { client }) =>
    before?.forEach(([key, list]) => client.setQueryData(key, list)),
  onSettled: (_data, _err, _vars, _ctx, { client }) =>
    client.invalidateQueries({ queryKey: workoutKeys.all }),
})

export function useDeleteWorkoutSet() {
  return useOfflineAction(deleteSet)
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
  const qc = useQueryClient()
  return useQuery({
    queryKey: skincareKeys.checks(day),
    queryFn: () => api.fetchSkincareChecks(day),
    ...offlineSeed<SkincareCheck>(
      qc,
      ['skincare', 'checks'],
      (c) => c.day === day,
      (c) => c.step_id,
    ),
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

const toggleStep = offlineAction('skincare.step', {
  run: ({ stepId, day, done }: SkincareCheckVars) =>
    done ? api.checkSkincareStep(stepId, day) : api.uncheckSkincareStep(stepId, day),
  label: () => 'marcar um passo de skincare',
  onMutate: async ({ stepId, day, done }, { client: qc }) => {
    const key = skincareKeys.checks(day)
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
  onError: (_err, { day }, ctx, { client }) =>
    client.setQueryData(skincareKeys.checks(day), ctx?.previous),
  onSettled: (_data, _err, { day }, _ctx, { client }) =>
    client.invalidateQueries({ queryKey: skincareKeys.checks(day) }),
})

/** Marca ou desmarca na hora; se o banco recusar, volta como estava. */
export function useToggleSkincareStep() {
  return useOfflineAction(toggleStep)
}
