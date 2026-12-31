import { type FormEvent, useId, useState } from 'react'
import type { DeadlineKind } from '../../lib/db'
import { Button } from '../../ui/Button'
import { Checkbox } from '../../ui/Checkbox'
import { Dialog } from '../../ui/Dialog'
import { Field, Input } from '../../ui/Field'
import { useToast } from '../../ui/useToast'
import {
  DEFAULT_REMIND_DAYS,
  type DeadlineDraft as Draft,
  type DeadlineErrors as Errors,
  KIND_LABELS,
  REMIND_OPTIONS,
  validateDeadline,
} from './deadlines'
import { useCreateDeadline } from './hooks'

/** Novo prazo (prova ou trabalho) de uma disciplina: vira item na agenda. */
export function DeadlineForm({ courseId, onClose }: { courseId: string; onClose: () => void }) {
  const id = useId()
  const [draft, setDraft] = useState<Draft>({
    title: '',
    kind: 'prova',
    date: '',
    time: '',
    notes: '',
    remindDays: DEFAULT_REMIND_DAYS,
  })
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const create = useCreateDeadline()
  const toast = useToast()

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }))
  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  function toggleRemind(days: number, on: boolean) {
    set('remindDays', on ? [...draft.remindDays, days] : draft.remindDays.filter((d) => d !== days))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found = validateDeadline(draft)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    try {
      await create.mutateAsync({
        courseId,
        title: draft.title.trim(),
        kind: draft.kind,
        date: draft.date,
        startTime: draft.time || null,
        notes: draft.notes.trim() || null,
        remindDays: draft.remindDays,
      })
      toast.show('Prazo na agenda.')
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title="Novo prazo" onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field id={`${id}-title`} label="Nome" error={errors.title}>
          <Input
            {...a11y('title')}
            data-autofocus
            value={draft.title}
            onChange={(e) => set('title', e.target.value)}
            maxLength={280}
            placeholder="Ex.: P1, Trabalho final"
          />
        </Field>

        <fieldset>
          <legend className="mb-1.5 text-sm text-muted">Tipo</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(KIND_LABELS) as DeadlineKind[]).map((k) => (
              <label key={k} className="cursor-pointer">
                <input
                  type="radio"
                  name={`${id}-kind`}
                  value={k}
                  checked={draft.kind === k}
                  onChange={() => set('kind', k)}
                  className="peer sr-only"
                />
                <span className="flex min-h-11 items-center rounded-xl border border-line px-4 text-sm peer-checked:border-plum peer-checked:bg-lavender-mist peer-checked:font-medium peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-plum">
                  {KIND_LABELS[k]}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-date`} label="Data" error={errors.date}>
            <Input
              {...a11y('date')}
              type="date"
              value={draft.date}
              onChange={(e) => set('date', e.target.value)}
            />
          </Field>
          <Field id={`${id}-time`} label="Horário" optional>
            <Input
              id={`${id}-time`}
              type="time"
              value={draft.time}
              onChange={(e) => set('time', e.target.value)}
            />
          </Field>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm text-muted">Lembretes</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {REMIND_OPTIONS.map((o) => (
              <label key={o.days} className="flex min-h-11 items-center gap-2 text-sm">
                <Checkbox
                  checked={draft.remindDays.includes(o.days)}
                  onChange={(e) => toggleRemind(o.days, e.target.checked)}
                />
                {o.label}
              </label>
            ))}
          </div>
        </fieldset>

        <Field id={`${id}-notes`} label="Anotações" optional>
          <textarea
            id={`${id}-notes`}
            value={draft.notes}
            onChange={(e) => set('notes', e.target.value)}
            rows={2}
            maxLength={20000}
            placeholder="Ex.: matéria até a aula 8, entregar no Moodle"
            className="w-full rounded-xl border border-line bg-surface px-3 py-2"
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
            {create.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
