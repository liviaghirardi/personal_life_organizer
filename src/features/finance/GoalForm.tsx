import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { FinancialGoal } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { fromCents, moneyInput, parseMoney } from './finance'
import { useCreateGoal, useDeleteGoal, useUpdateGoal } from './hooks'

type Draft = { name: string; target: string; date: string; starting: string }
type Errors = Partial<Record<keyof Draft, string>>

function isDuplicate(err: unknown) {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505'
}

const DUPLICATE = 'Já existe uma meta com esse nome.'

/** Criar ou editar uma meta de investimento: quanto, até quando e quanto já tem. */
export function GoalForm({
  goal,
  goals,
  today,
  onClose,
}: {
  goal?: FinancialGoal
  /** Todas as metas ativas, para a posição e para avisar de nome repetido. */
  goals: FinancialGoal[]
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<Draft>(() => ({
    name: goal?.name ?? '',
    target: goal ? moneyInput(goal.target_amount) : '',
    date: goal?.target_date ?? '',
    starting: goal && goal.starting_amount > 0 ? moneyInput(goal.starting_amount) : '',
  }))
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateGoal()
  const update = useUpdateGoal()
  const remove = useDeleteGoal()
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

  function validate(): Errors {
    const found: Errors = {}
    const name = draft.name.trim()
    if (!name) found.name = 'Dê um nome à meta.'
    else if (
      goals.some((g) => g.id !== goal?.id && g.name.trim().toLowerCase() === name.toLowerCase())
    )
      found.name = DUPLICATE
    if (!draft.target.trim()) found.target = 'Quanto você quer juntar?'
    else if (parseMoney(draft.target) === null) found.target = 'Use um valor como 5.000,00.'
    // Ao editar, uma data que já passou pode ficar como está.
    if (draft.date && draft.date < today && draft.date !== goal?.target_date)
      found.date = 'Escolha uma data a partir de hoje.'
    if (draft.starting.trim() && parseMoney(draft.starting) === null)
      found.starting = 'Use um valor como 500,00, ou deixe em branco.'
    return found
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found = validate()
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const values = {
      name: draft.name.trim(),
      target_amount: fromCents(parseMoney(draft.target) ?? 0),
      target_date: draft.date || null,
      starting_amount: draft.starting.trim() ? fromCents(parseMoney(draft.starting) ?? 0) : 0,
    }
    try {
      if (goal) {
        await update.mutateAsync({ id: goal.id, changes: values })
        toast.show('Meta atualizada.')
      } else {
        const position = goals.reduce((max, g) => Math.max(max, g.position + 1), 0)
        await create.mutateAsync({ ...values, position })
        toast.show('Meta criada. Cada aporte conta.')
      }
      onClose()
    } catch (err) {
      if (isDuplicate(err)) {
        setErrors({ name: DUPLICATE })
        document.getElementById(`${id}-name`)?.focus()
      } else {
        setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
      }
    }
  }

  async function onDelete() {
    if (!goal) return
    try {
      await remove.mutateAsync(goal.id)
      toast.show('Meta excluída. Os aportes continuam nos lançamentos.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={goal ? 'Editar meta' : 'Nova meta'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          Com o valor e a data, o LUNÉ calcula quanto guardar por mês. Os aportes registrados vão
          enchendo a barra.
        </p>
        <Field id={`${id}-name`} label="Nome" error={errors.name}>
          <input
            {...a11y('name')}
            data-autofocus
            value={draft.name}
            onChange={(e) => set('name')(e.target.value)}
            maxLength={200}
            placeholder="Ex.: Reserva de emergência, intercâmbio"
            className={field}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-target`} label="Valor da meta (R$)" error={errors.target}>
            <input
              {...a11y('target')}
              inputMode="decimal"
              value={draft.target}
              onChange={(e) => set('target')(e.target.value)}
              maxLength={16}
              placeholder="0,00"
              className={field}
            />
          </Field>
          <Field id={`${id}-date`} label="Até quando" optional error={errors.date}>
            <input
              {...a11y('date')}
              type="date"
              min={today}
              value={draft.date}
              onChange={(e) => set('date')(e.target.value)}
              className={field}
            />
          </Field>
        </div>
        <Field
          id={`${id}-starting`}
          label="Quanto você já tem guardado (R$)"
          optional
          error={errors.starting}
        >
          <input
            {...a11y('starting')}
            inputMode="decimal"
            value={draft.starting}
            onChange={(e) => set('starting')(e.target.value)}
            maxLength={16}
            placeholder="0,00"
            className={field}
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
              Excluir a meta {goal?.name}? Os aportes continuam nos lançamentos.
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
            {goal ? (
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
