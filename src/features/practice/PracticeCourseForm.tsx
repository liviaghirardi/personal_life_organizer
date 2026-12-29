import { Check, Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { PracticeCourse, PracticeGoalUnit, PracticeKind } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { COURSE_COLORS } from '../studies/courses'
import { Field, field } from '../studies/Field'
import { useCreatePracticeCourse, useDeletePracticeCourse, useUpdatePracticeCourse } from './hooks'
import {
  goalText,
  KIND_LABELS,
  parseGoal,
  type PracticeCourseDraft as Draft,
  type PracticeCourseErrors as Errors,
  validatePracticeCourse,
} from './practice'

function toDraft(c?: PracticeCourse): Draft {
  return {
    name: c?.name ?? '',
    kind: c?.kind ?? 'idioma',
    platform: c?.platform ?? '',
    color: c?.color ?? COURSE_COLORS[0].value,
    goal_unit: c?.goal_unit ?? 'minutos',
    weekly_goal: c ? goalText(c) : '',
  }
}

function isDuplicate(err: unknown) {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505'
}

/** Criar ou editar um curso ou idioma, com a meta da semana. */
export function PracticeCourseForm({
  course,
  position = 0,
  onClose,
}: {
  course?: PracticeCourse
  position?: number
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState(() => toDraft(course))
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreatePracticeCourse()
  const update = useUpdatePracticeCourse()
  const remove = useDeletePracticeCourse()
  const toast = useToast()
  const saving = create.isPending || update.isPending

  const set =
    <K extends keyof Draft>(key: K) =>
    (value: Draft[K]) =>
      setDraft((d) => ({ ...d, [key]: value }))
  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found = validatePracticeCourse(draft)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const values = {
      name: draft.name.trim(),
      kind: draft.kind,
      platform: draft.platform.trim() || null,
      color: draft.color,
      goal_unit: draft.goal_unit,
      weekly_goal: parseGoal(draft.weekly_goal, draft.goal_unit) ?? 1,
    }
    try {
      if (course) {
        await update.mutateAsync({ id: course.id, changes: values })
        toast.show('Curso atualizado.')
      } else {
        await create.mutateAsync({ ...values, position })
        toast.show('Curso criado. Agora é só registrar cada prática.')
      }
      onClose()
    } catch (err) {
      if (isDuplicate(err)) {
        setErrors({ name: 'Você já tem um curso com esse nome.' })
        document.getElementById(`${id}-name`)?.focus()
      } else {
        setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
      }
    }
  }

  async function onDelete() {
    if (!course) return
    try {
      await remove.mutateAsync(course.id)
      toast.show('Curso excluído.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  const minutes = draft.goal_unit === 'minutos'

  return (
    <Dialog title={course ? 'Editar curso' : 'Novo curso'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field id={`${id}-name`} label="Nome" error={errors.name}>
          <input
            {...a11y('name')}
            data-autofocus
            value={draft.name}
            onChange={(e) => set('name')(e.target.value)}
            maxLength={200}
            placeholder="Ex.: Inglês, Curso de UX"
            className={field}
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-kind`} label="Tipo">
            <select
              id={`${id}-kind`}
              value={draft.kind}
              onChange={(e) => set('kind')(e.target.value as PracticeKind)}
              className={field}
            >
              {Object.entries(KIND_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field id={`${id}-platform`} label="Onde estuda" optional>
            <input
              id={`${id}-platform`}
              value={draft.platform}
              onChange={(e) => set('platform')(e.target.value)}
              maxLength={200}
              placeholder="Ex.: Duolingo, Alura"
              className={field}
            />
          </Field>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm text-muted">Meta da semana em</legend>
          <div className="flex gap-2">
            {(['minutos', 'licoes'] as PracticeGoalUnit[]).map((unit) => (
              <label key={unit} className="cursor-pointer">
                <input
                  type="radio"
                  name={`${id}-unit`}
                  value={unit}
                  checked={draft.goal_unit === unit}
                  onChange={() => set('goal_unit')(unit)}
                  className="peer sr-only"
                />
                <span className="flex min-h-11 items-center rounded-xl border border-line px-4 text-sm peer-checked:border-plum peer-checked:bg-lilac-wash peer-checked:font-semibold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-plum">
                  {unit === 'minutos' ? 'Tempo' : 'Lições'}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <Field
          id={`${id}-weekly_goal`}
          label={minutes ? 'Tempo por semana' : 'Lições por semana'}
          error={errors.weekly_goal}
        >
          <input
            {...a11y('weekly_goal')}
            inputMode={minutes ? 'text' : 'numeric'}
            value={draft.weekly_goal}
            onChange={(e) => set('weekly_goal')(e.target.value)}
            maxLength={10}
            placeholder={minutes ? 'Ex.: 2h30 ou 150' : 'Ex.: 5'}
            className={field}
          />
        </Field>

        <fieldset>
          <legend className="mb-1.5 text-sm text-muted">Cor</legend>
          <div className="flex flex-wrap gap-2">
            {COURSE_COLORS.map((c) => (
              <label key={c.value} className="relative cursor-pointer">
                <input
                  type="radio"
                  name={`${id}-color`}
                  value={c.value}
                  checked={draft.color.toUpperCase() === c.value}
                  onChange={() => set('color')(c.value)}
                  className="peer sr-only"
                />
                <span
                  className="flex size-10 items-center justify-center rounded-xl border border-line peer-checked:ring-2 peer-checked:ring-plum peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-plum"
                  style={{ backgroundColor: c.value }}
                >
                  {draft.color.toUpperCase() === c.value && (
                    <Check
                      size={16}
                      strokeWidth={2.2}
                      aria-hidden="true"
                      className="text-on-cover"
                    />
                  )}
                </span>
                <span className="sr-only">{c.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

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
            <p className="text-sm">Excluir o curso com todos os registros de prática?</p>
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
            {course ? (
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
