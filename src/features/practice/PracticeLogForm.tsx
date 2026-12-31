import { type FormEvent, useId, useState } from 'react'
import { type ISODate, startOfWeek } from '../../lib/dates'
import type { NewPracticeLog, PracticeCourse, PracticeLog } from '../../lib/db'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Field, Input, Select } from '../../ui/Field'
import { useToast } from '../../ui/useToast'
import { useCreatePracticeLog } from './hooks'
import {
  formatMinutes,
  logAmount,
  parseCount,
  parseDuration,
  type PracticeLogDraft as Draft,
  type PracticeLogErrors as Errors,
  QUICK_MINUTES,
  validatePracticeLog,
  weekProgress,
} from './practice'

/** Registro rápido de uma prática: dia, tempo e/ou lições e o que fez. */
export function PracticeLogForm({
  courses,
  courseId,
  logs,
  today,
  onClose,
}: {
  courses: PracticeCourse[]
  /** Curso já escolhido (botão do cartão). */
  courseId?: string
  /** Registros carregados, para saber se a meta foi batida agora. */
  logs: PracticeLog[]
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<Draft>({
    course_id: courseId ?? courses[0]?.id ?? '',
    practiced_on: today,
    minutes: '',
    lessons: '',
    note: '',
  })
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const create = useCreatePracticeLog()
  const toast = useToast()

  const course = courses.find((c) => c.id === draft.course_id)
  const unit = course?.goal_unit ?? 'minutos'
  const set = (key: keyof Draft) => (value: string) => setDraft((d) => ({ ...d, [key]: value }))
  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found = validatePracticeLog(draft, today, unit)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first || !course) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    try {
      const log: NewPracticeLog & Pick<PracticeLog, 'practiced_on' | 'minutes' | 'lessons'> = {
        course_id: course.id,
        practiced_on: draft.practiced_on,
        minutes: draft.minutes.trim() ? parseDuration(draft.minutes) : null,
        lessons: draft.lessons.trim() ? parseCount(draft.lessons) : null,
        note: draft.note.trim() || null,
      }
      await create.mutateAsync(log)
      const weekStart = startOfWeek(today)
      const before = weekProgress(course, logs, weekStart)
      const reached =
        log.practiced_on >= weekStart &&
        before.done < before.total &&
        before.done + logAmount(log, unit) >= before.total
      toast.show(
        reached ? `Meta da semana de ${course.name} batida. Que orgulho!` : 'Prática registrada.',
      )
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  const amountField = (key: 'minutes' | 'lessons') =>
    key === 'minutes' ? (
      <Field
        key={key}
        id={`${id}-minutes`}
        label="Tempo"
        error={errors.minutes}
        optional={unit !== 'minutos'}
      >
        <Input
          {...a11y('minutes')}
          data-autofocus={unit === 'minutos' || undefined}
          value={draft.minutes}
          onChange={(e) => set('minutes')(e.target.value)}
          maxLength={10}
          placeholder="Ex.: 30 ou 1h15"
        />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Atalhos de tempo">
          {QUICK_MINUTES.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={parseDuration(draft.minutes) === m}
              onClick={() => set('minutes')(String(m))}
              className="min-h-9 rounded-full border border-line px-3 text-[13px] aria-pressed:border-plum aria-pressed:bg-lilac-wash aria-pressed:font-semibold"
            >
              {formatMinutes(m)}
            </button>
          ))}
        </div>
      </Field>
    ) : (
      <Field
        key={key}
        id={`${id}-lessons`}
        label="Lições"
        error={errors.lessons}
        optional={unit !== 'licoes'}
      >
        <Input
          {...a11y('lessons')}
          data-autofocus={unit === 'licoes' || undefined}
          inputMode="numeric"
          value={draft.lessons}
          onChange={(e) => set('lessons')(e.target.value)}
          maxLength={3}
          placeholder="Ex.: 2"
        />
      </Field>
    )

  return (
    <Dialog title="Registrar prática" onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-course_id`} label="Curso" error={errors.course_id}>
            <Select
              {...a11y('course_id')}
              value={draft.course_id}
              onChange={(e) => set('course_id')(e.target.value)}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field id={`${id}-practiced_on`} label="Dia" error={errors.practiced_on}>
            <Input
              {...a11y('practiced_on')}
              type="date"
              max={today}
              value={draft.practiced_on}
              onChange={(e) => set('practiced_on')(e.target.value)}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {(unit === 'minutos'
            ? (['minutes', 'lessons'] as const)
            : (['lessons', 'minutes'] as const)
          ).map(amountField)}
        </div>

        <Field id={`${id}-note`} label="O que você fez" optional>
          <Input
            id={`${id}-note`}
            value={draft.note}
            onChange={(e) => set('note')(e.target.value)}
            maxLength={500}
            placeholder="Ex.: Unidade 4, episódio de podcast"
          />
        </Field>

        {serverError && (
          <p role="alert" className="text-sm text-plum">
            {serverError}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button onClick={onClose} variant="quiet">
            Cancelar
          </Button>
          <Button type="submit" disabled={create.isPending} size="lg">
            {create.isPending ? 'Salvando…' : 'Registrar'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
