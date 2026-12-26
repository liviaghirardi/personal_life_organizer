import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { type DueBill, shortDate } from './finance'
import { useDeleteBillPlan, useSaveBillPlan } from './hooks'

/** Quando a pessoa pretende pagar este vencimento. */
export function PlanForm({
  due,
  today,
  onClose,
}: {
  due: DueBill
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  const [date, setDate] = useState<string>(due.plannedOn ?? '')
  const [error, setError] = useState<string | undefined>()
  const [serverError, setServerError] = useState<string | null>(null)
  const save = useSaveBillPlan()
  const clear = useDeleteBillPlan()
  const toast = useToast()
  const busy = save.isPending || clear.isPending
  const key = { bill_id: due.bill.id, due_on: due.dueOn }

  async function run(action: () => Promise<unknown>, done: string) {
    setServerError(null)
    try {
      await action()
      toast.show(done)
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    // Uma previsão que já passou pode ficar como está.
    const problem = !date
      ? 'Escolha o dia.'
      : date < today && date !== due.plannedOn
        ? 'Escolha uma data a partir de hoje.'
        : undefined
    setError(problem)
    if (problem) {
      document.getElementById(`${id}-date`)?.focus()
      return
    }
    void run(() => save.mutateAsync({ ...key, planned_on: date }), 'Data prevista salva.')
  }

  return (
    <Dialog title={`Quando pagar ${due.bill.name}`} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          Vale só para o vencimento de {shortDate(due.dueOn)}. O vencimento e o lembrete da agenda
          não mudam.
        </p>
        <Field id={`${id}-date`} label="Data prevista" error={error}>
          <input
            id={`${id}-date`}
            data-autofocus
            type="date"
            min={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-date-error` : `${id}-date-hint`}
            className={field}
          />
          {!error && date > due.dueOn && (
            <p id={`${id}-date-hint`} className="text-sm text-muted">
              Fica depois do vencimento. Confira se há multa ou juros.
            </p>
          )}
        </Field>
        {serverError && (
          <p role="alert" className="text-sm text-plum">
            {serverError}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {due.plannedOn && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(() => clear.mutateAsync(key), 'Data prevista removida.')}
              className="mr-auto min-h-11 rounded-xl px-3 text-sm text-plum hover:bg-porcelain disabled:opacity-60"
            >
              Tirar a data
            </button>
          )}
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
          >
            {save.isPending ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
