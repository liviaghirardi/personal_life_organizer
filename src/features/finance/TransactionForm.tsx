import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { FinancialGoal, Transaction, TransactionKind } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { fromCents, moneyInput, parseMoney } from './finance'
import { useCreateTransaction, useDeleteTransaction, useUpdateTransaction } from './hooks'

type Draft = {
  kind: TransactionKind
  amount: string
  description: string
  category: string
  occurred_on: ISODate
  notes: string
  goal_id: string
}
type Errors = Partial<Record<'amount' | 'description' | 'occurred_on', string>>

function validateTransaction(d: Draft): Errors {
  const errors: Errors = {}
  if (!d.amount.trim()) errors.amount = 'Quanto foi?'
  else if (parseMoney(d.amount) === null) errors.amount = 'Use um valor como 49,90.'
  if (!d.description.trim()) errors.description = 'Dê um nome ao lançamento.'
  if (!d.occurred_on) errors.occurred_on = 'Escolha o dia.'
  return errors
}

/** Criar ou editar um lançamento. Pagamento de conta é sempre saída. */
export function TransactionForm({
  transaction,
  today,
  categories,
  goals = [],
  onClose,
}: {
  transaction?: Transaction
  today: ISODate
  categories: string[]
  /** Metas ativas: um lançamento pode ser aporte (saída) ou resgate (entrada) de uma. */
  goals?: FinancialGoal[]
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<Draft>(() => ({
    kind: transaction?.kind ?? 'saida',
    amount: transaction ? moneyInput(transaction.amount) : '',
    description: transaction?.description ?? '',
    category: transaction?.category ?? '',
    occurred_on: transaction?.occurred_on ?? today,
    notes: transaction?.notes ?? '',
    goal_id: transaction?.goal_id ?? '',
  }))
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateTransaction()
  const update = useUpdateTransaction()
  const remove = useDeleteTransaction()
  const toast = useToast()
  const saving = create.isPending || update.isPending
  const isBillPayment = Boolean(transaction?.bill_id)
  const showGoal = !isBillPayment && (goals.length > 0 || Boolean(draft.goal_id))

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
    const found = validateTransaction(draft)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const values = {
      kind: isBillPayment ? ('saida' as const) : draft.kind,
      amount: fromCents(parseMoney(draft.amount) ?? 0),
      description: draft.description.trim(),
      category: draft.category.trim() || null,
      occurred_on: draft.occurred_on,
      notes: draft.notes.trim() || null,
      goal_id: isBillPayment ? null : draft.goal_id || null,
    }
    try {
      if (transaction) {
        await update.mutateAsync({ id: transaction.id, changes: values })
        toast.show('Lançamento atualizado.')
      } else {
        await create.mutateAsync(values)
        toast.show(values.kind === 'entrada' ? 'Entrada registrada.' : 'Saída registrada.')
      }
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  async function onDelete() {
    if (!transaction) return
    try {
      await remove.mutateAsync(transaction.id)
      toast.show(
        isBillPayment
          ? 'Pagamento desfeito. A conta voltou a ficar pendente.'
          : 'Lançamento excluído.',
      )
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={transaction ? 'Editar lançamento' : 'Novo lançamento'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {isBillPayment ? (
          <p className="rounded-xl bg-porcelain px-3 py-2 text-sm text-muted">
            Pagamento de conta fixa. Excluir deixa a conta pendente de novo.
          </p>
        ) : (
          <fieldset>
            <legend className="mb-1.5 text-sm text-muted">Tipo</legend>
            <div className="flex gap-2">
              {(['saida', 'entrada'] as TransactionKind[]).map((kind) => (
                <label key={kind} className="cursor-pointer">
                  <input
                    type="radio"
                    name={`${id}-kind`}
                    value={kind}
                    checked={draft.kind === kind}
                    onChange={() => set('kind')(kind)}
                    className="peer sr-only"
                  />
                  <span className="flex min-h-11 items-center rounded-xl border border-line px-4 text-sm peer-checked:border-plum peer-checked:bg-lilac-wash peer-checked:font-semibold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-plum">
                    {kind === 'saida' ? 'Saída' : 'Entrada'}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={`${id}-amount`} label="Valor (R$)" error={errors.amount}>
            <input
              {...a11y('amount')}
              data-autofocus
              inputMode="decimal"
              value={draft.amount}
              onChange={(e) => set('amount')(e.target.value)}
              maxLength={16}
              placeholder="0,00"
              className={field}
            />
          </Field>
          <Field id={`${id}-occurred_on`} label="Dia" error={errors.occurred_on}>
            <input
              {...a11y('occurred_on')}
              type="date"
              value={draft.occurred_on}
              onChange={(e) => set('occurred_on')(e.target.value)}
              className={field}
            />
          </Field>
        </div>

        <Field id={`${id}-description`} label="Descrição" error={errors.description}>
          <input
            {...a11y('description')}
            value={draft.description}
            onChange={(e) => set('description')(e.target.value)}
            maxLength={200}
            placeholder={draft.kind === 'entrada' ? 'Ex.: Salário, bolsa' : 'Ex.: Mercado, Uber'}
            className={field}
          />
        </Field>

        <Field id={`${id}-category`} label="Categoria" optional>
          <input
            id={`${id}-category`}
            list={`${id}-categories`}
            value={draft.category}
            onChange={(e) => set('category')(e.target.value)}
            maxLength={60}
            placeholder="Ex.: Alimentação"
            className={field}
          />
          <datalist id={`${id}-categories`}>
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>

        {showGoal && (
          <Field id={`${id}-goal`} label="Meta" optional>
            <select
              id={`${id}-goal`}
              value={draft.goal_id}
              onChange={(e) => set('goal_id')(e.target.value)}
              aria-describedby={`${id}-goal-hint`}
              className={field}
            >
              <option value="">Nenhuma</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
              {draft.goal_id && !goals.some((g) => g.id === draft.goal_id) && (
                <option value={draft.goal_id}>Meta arquivada</option>
              )}
            </select>
            <p id={`${id}-goal-hint`} className="text-sm text-muted">
              {draft.kind === 'saida'
                ? 'Saída ligada a uma meta conta como aporte.'
                : 'Entrada ligada a uma meta conta como resgate.'}
            </p>
          </Field>
        )}

        <Field id={`${id}-notes`} label="Observações" optional>
          <textarea
            id={`${id}-notes`}
            value={draft.notes}
            onChange={(e) => set('notes')(e.target.value)}
            maxLength={2000}
            rows={2}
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
              {isBillPayment ? 'Desfazer este pagamento?' : 'Excluir este lançamento?'}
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
            {transaction ? (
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
