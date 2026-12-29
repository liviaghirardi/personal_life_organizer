import { Check, Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import { useNavigate } from 'react-router'
import type { Course, CourseStatus } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import {
  COURSE_COLORS,
  type CourseDraft as Draft,
  type CourseErrors as Errors,
  formatScore,
  parseDecimal,
  STATUS_LABELS,
  suggestCode,
  validateCourse,
} from './courses'
import { Field, field } from './Field'
import { useCreateCourse, useDeleteCourse, useUpdateCourse } from './hooks'

function toDraft(c?: Course): Draft {
  return {
    name: c?.name ?? '',
    code: c?.code ?? '',
    color: c?.color ?? COURSE_COLORS[0].value,
    teacher: c?.teacher ?? '',
    schedule: c?.schedule ?? '',
    term: c?.term ?? '',
    status: c?.status ?? 'cursando',
    passing_grade: formatScore(c?.passing_grade ?? 6),
  }
}

const clean = (v: string) => v.trim() || null

function isDuplicate(err: unknown) {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505'
}

/** Criar ou editar uma disciplina. */
export function CourseForm({
  course,
  position = 0,
  onClose,
}: {
  course?: Course
  /** Posição da nova disciplina na lista. */
  position?: number
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState(() => toDraft(course))
  // A sigla acompanha o nome até a pessoa mexer nela.
  const [codeTouched, setCodeTouched] = useState(Boolean(course?.code))
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateCourse()
  const update = useUpdateCourse()
  const remove = useDeleteCourse()
  const toast = useToast()
  const navigate = useNavigate()
  const saving = create.isPending || update.isPending

  const set = (key: keyof Draft) => (value: string) => setDraft((d) => ({ ...d, [key]: value }))
  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  function onName(name: string) {
    setDraft((d) => ({ ...d, name, code: codeTouched ? d.code : suggestCode(name) }))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found = validateCourse(draft)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const values = {
      name: draft.name.trim(),
      code: clean(draft.code)?.toUpperCase() ?? null,
      color: draft.color,
      teacher: clean(draft.teacher),
      schedule: clean(draft.schedule),
      term: clean(draft.term),
      status: draft.status,
      passing_grade: parseDecimal(draft.passing_grade),
    }
    try {
      if (course) {
        await update.mutateAsync({ id: course.id, changes: values })
        toast.show('Disciplina atualizada.')
        onClose()
      } else {
        const created = await create.mutateAsync({ ...values, position })
        toast.show('Disciplina criada. Agora é só lançar as avaliações.')
        onClose()
        navigate(`/estudos/disciplinas/${created.id}`)
      }
    } catch (err) {
      if (isDuplicate(err)) {
        setErrors({ name: 'Você já tem uma disciplina com esse nome.' })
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
      toast.show('Disciplina excluída.')
      onClose()
      navigate('/estudos')
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={course ? 'Editar disciplina' : 'Nova disciplina'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_7rem]">
          <Field id={`${id}-name`} label="Nome" error={errors.name}>
            <input
              {...a11y('name')}
              data-autofocus
              value={draft.name}
              onChange={(e) => onName(e.target.value)}
              maxLength={200}
              placeholder="Ex.: Frameworks Front-end"
              className={field}
            />
          </Field>
          <Field id={`${id}-code`} label="Sigla" error={errors.code} optional>
            <input
              {...a11y('code')}
              value={draft.code}
              onChange={(e) => {
                setCodeTouched(true)
                set('code')(e.target.value)
              }}
              maxLength={10}
              className={`${field} uppercase`}
            />
          </Field>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm text-muted">Cor da capa</legend>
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-teacher`} label="Professor(a)" optional>
            <input
              id={`${id}-teacher`}
              value={draft.teacher}
              onChange={(e) => set('teacher')(e.target.value)}
              maxLength={200}
              className={field}
            />
          </Field>
          <Field id={`${id}-schedule`} label="Horário" optional>
            <input
              id={`${id}-schedule`}
              value={draft.schedule}
              onChange={(e) => set('schedule')(e.target.value)}
              maxLength={200}
              placeholder="Ex.: Seg e Qua, 19h"
              className={field}
            />
          </Field>
          <Field id={`${id}-term`} label="Semestre" optional>
            <input
              id={`${id}-term`}
              value={draft.term}
              onChange={(e) => set('term')(e.target.value)}
              maxLength={50}
              placeholder="Ex.: 2027.1"
              className={field}
            />
          </Field>
          <Field id={`${id}-status`} label="Status">
            <select
              id={`${id}-status`}
              value={draft.status}
              onChange={(e) => set('status')(e.target.value as CourseStatus)}
              className={field}
            >
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            id={`${id}-passing_grade`}
            label="Média para aprovação"
            error={errors.passing_grade}
          >
            <input
              {...a11y('passing_grade')}
              inputMode="decimal"
              value={draft.passing_grade}
              onChange={(e) => set('passing_grade')(e.target.value)}
              maxLength={5}
              className={field}
            />
          </Field>
        </div>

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
              Excluir a disciplina com todas as notas, páginas do caderno e materiais?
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
