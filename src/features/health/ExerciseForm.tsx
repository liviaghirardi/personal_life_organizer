import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { WorkoutExercise } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import {
  useCreateWorkoutExercise,
  useDeleteWorkoutExercise,
  useUpdateWorkoutExercise,
} from './hooks'
import { WEEKDAY_NAMES } from './workout'

type Draft = { name: string; weekday: number; sets: string; reps: string; notes: string }
type Errors = Partial<Record<'name' | 'sets' | 'reps', string>>

/** Criar ou editar um exercício do plano semanal. */
export function ExerciseForm({
  exercise,
  weekday,
  exercises,
  onClose,
}: {
  exercise?: WorkoutExercise
  /** Dia em que o exercício novo entra. */
  weekday: number
  /** Todo o plano, para a posição no fim do dia. */
  exercises: WorkoutExercise[]
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<Draft>(() => ({
    name: exercise?.name ?? '',
    weekday: exercise?.weekday ?? weekday,
    sets: exercise?.target_sets ? String(exercise.target_sets) : '',
    reps: exercise?.target_reps ?? '',
    notes: exercise?.notes ?? '',
  }))
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateWorkoutExercise()
  const update = useUpdateWorkoutExercise()
  const remove = useDeleteWorkoutExercise()
  const toast = useToast()
  const saving = create.isPending || update.isPending

  const set =
    <K extends keyof Draft>(key: K) =>
    (value: Draft[K]) => {
      setDraft((d) => ({ ...d, [key]: value }))
      setErrors((e) => (key in e ? { ...e, [key]: undefined } : e))
    }
  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found: Errors = {}
    if (!draft.name.trim()) found.name = 'Dê um nome ao exercício.'
    const sets = draft.sets.trim()
    if (sets && !(/^\d{1,2}$/.test(sets) && Number(sets) >= 1 && Number(sets) <= 20))
      found.sets = 'Use um número de 1 a 20, ou deixe em branco.'
    if (draft.reps.trim().length > 20) found.reps = 'Use algo curto, como 8 a 12.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const values = {
      name: draft.name.trim(),
      weekday: draft.weekday,
      target_sets: sets ? Number(sets) : null,
      target_reps: draft.reps.trim() || null,
      notes: draft.notes.trim() || null,
    }
    try {
      if (exercise) {
        // Mudou de dia: vai para o fim da lista do novo dia.
        const changes =
          values.weekday === exercise.weekday
            ? values
            : { ...values, position: nextPosition(exercises, values.weekday) }
        await update.mutateAsync({ id: exercise.id, changes })
        toast.show('Exercício atualizado.')
      } else {
        await create.mutateAsync({ ...values, position: nextPosition(exercises, values.weekday) })
        toast.show('Exercício no plano.')
      }
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  async function onDelete() {
    if (!exercise) return
    try {
      await remove.mutateAsync(exercise.id)
      toast.show('Exercício tirado do plano. As séries continuam no histórico.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={exercise ? 'Editar exercício' : 'Novo exercício'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_10rem]">
          <Field id={`${id}-name`} label="Exercício" error={errors.name}>
            <input
              {...a11y('name')}
              data-autofocus
              value={draft.name}
              onChange={(e) => set('name')(e.target.value)}
              maxLength={80}
              placeholder="Ex.: Agachamento, corrida"
              className={field}
            />
          </Field>
          <Field id={`${id}-weekday`} label="Dia">
            <select
              id={`${id}-weekday`}
              value={draft.weekday}
              onChange={(e) => set('weekday')(Number(e.target.value))}
              className={field}
            >
              {WEEKDAY_NAMES.map((name, i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-sets`} label="Séries" optional error={errors.sets}>
            <input
              {...a11y('sets')}
              inputMode="numeric"
              value={draft.sets}
              onChange={(e) => set('sets')(e.target.value)}
              maxLength={2}
              placeholder="Ex.: 3"
              className={field}
            />
          </Field>
          <Field id={`${id}-reps`} label="Repetições" optional error={errors.reps}>
            <input
              {...a11y('reps')}
              value={draft.reps}
              onChange={(e) => set('reps')(e.target.value)}
              maxLength={20}
              placeholder="Ex.: 8 a 12"
              className={field}
            />
          </Field>
        </div>
        <Field id={`${id}-notes`} label="Observações" optional>
          <textarea
            id={`${id}-notes`}
            value={draft.notes}
            onChange={(e) => set('notes')(e.target.value)}
            maxLength={500}
            rows={2}
            placeholder="Ex.: descanso de 90 segundos"
            className={`${field} py-2`}
          />
        </Field>

        {serverError && (
          <p role="alert" className="text-sm text-plum">
            {serverError}
          </p>
        )}

        {confirmingDelete ? (
          <div
            role="group"
            aria-label="Confirmar exclusão"
            className="flex flex-col gap-3 rounded-xl border border-rose-dust/60 bg-rose-dust/10 p-3"
          >
            <p className="text-sm">
              Tirar {exercise?.name} do plano? As séries já registradas continuam no histórico.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="min-h-11 rounded-xl px-4 text-sm"
              >
                Manter
              </button>
              <button
                type="button"
                onClick={onDelete}
                disabled={remove.isPending}
                className="min-h-11 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
              >
                {remove.isPending ? 'Excluindo…' : 'Excluir'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {exercise ? (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-plum hover:bg-rose-dust/15"
              >
                <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
                Excluir
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm">
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
              >
                {saving ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </div>
        )}
      </form>
    </Dialog>
  )
}

function nextPosition(exercises: WorkoutExercise[], weekday: number): number {
  return exercises
    .filter((e) => e.weekday === weekday)
    .reduce((max, e) => Math.max(max, e.position + 1), 0)
}
