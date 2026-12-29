import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { Meal } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { formatTime } from './diet'
import { useCreateMeal, useDeleteMeal, useUpdateMeal } from './hooks'

type Draft = { name: string; time: string; notes: string }
type Errors = Partial<Record<'name' | 'time', string>>

/** Criar ou editar uma refeição do plano. */
export function MealForm({ meal, onClose }: { meal?: Meal; onClose: () => void }) {
  const id = useId()
  const [draft, setDraft] = useState<Draft>(() => ({
    name: meal?.name ?? '',
    time: meal ? formatTime(meal.at_time) : '',
    notes: meal?.notes ?? '',
  }))
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateMeal()
  const update = useUpdateMeal()
  const remove = useDeleteMeal()
  const toast = useToast()
  const saving = create.isPending || update.isPending

  const set = (key: keyof Draft) => (value: string) => {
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
    if (!draft.name.trim()) found.name = 'Dê um nome à refeição.'
    if (!/^\d{2}:\d{2}$/.test(draft.time)) found.time = 'Escolha o horário.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const values = {
      name: draft.name.trim(),
      at_time: draft.time,
      notes: draft.notes.trim() || null,
    }
    try {
      if (meal) {
        await update.mutateAsync({ id: meal.id, changes: values })
        toast.show('Refeição atualizada.')
      } else {
        await create.mutateAsync(values)
        toast.show('Refeição no plano.')
      }
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  async function onDelete() {
    if (!meal) return
    try {
      await remove.mutateAsync(meal.id)
      toast.show('Refeição tirada do plano.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={meal ? 'Editar refeição' : 'Nova refeição'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          O plano vale para todos os dias. Marque cada refeição quando fizer.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_9rem]">
          <Field id={`${id}-name`} label="Nome" error={errors.name}>
            <input
              {...a11y('name')}
              data-autofocus
              value={draft.name}
              onChange={(e) => set('name')(e.target.value)}
              maxLength={80}
              placeholder="Ex.: Café da manhã, lanche"
              className={field}
            />
          </Field>
          <Field id={`${id}-time`} label="Horário" error={errors.time}>
            <input
              {...a11y('time')}
              type="time"
              value={draft.time}
              onChange={(e) => set('time')(e.target.value)}
              className={field}
            />
          </Field>
        </div>
        <Field id={`${id}-notes`} label="O que comer" optional>
          <textarea
            id={`${id}-notes`}
            value={draft.notes}
            onChange={(e) => set('notes')(e.target.value)}
            maxLength={500}
            rows={2}
            placeholder="Ex.: fruta, iogurte e granola"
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
              Tirar {meal?.name} do plano? As marcações dela no histórico também somem.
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
            {meal ? (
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
