import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { FinancialGoal, SavingsPot, Transaction, TransactionKind } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { AccountField } from './AccountField'
import {
  entryType,
  type EntryType,
  type FinanceCategories,
  fromCents,
  GOAL_CATEGORY,
  moneyInput,
  NO_POT_NAME,
  parseMoney,
  RESERVE_CATEGORY,
} from './finance'
import {
  useAccountChoice,
  useCreateTransaction,
  useDeleteTransaction,
  useUpdateTransaction,
} from './hooks'

type Draft = {
  type: EntryType
  /** Só para reserva: guardar é saída do dia a dia; retirar é entrada. */
  move: TransactionKind
  amount: string
  description: string
  category: string
  occurred_on: ISODate
  notes: string
  /** Só para reserva: 'pot:<id>', 'goal:<id>' ou vazio. */
  place: string
}
const TYPES: { value: EntryType; label: string }[] = [
  { value: 'saida', label: 'Saída' },
  { value: 'entrada', label: 'Entrada' },
  { value: 'reserva', label: 'Reserva' },
]
const MOVES: { value: TransactionKind; label: string }[] = [
  { value: 'saida', label: 'Guardar' },
  { value: 'entrada', label: 'Retirar' },
]
const PLACEHOLDER: Record<EntryType, string> = {
  saida: 'Ex.: Mercado, Uber',
  entrada: 'Ex.: Salário, bolsa',
  reserva: 'Ex.: Dinheiro da viagem',
}
const CREATED: Record<EntryType, string> = {
  saida: 'Saída registrada.',
  entrada: 'Entrada registrada.',
  reserva: 'Reserva registrada.',
}

const placeOf = (t?: Transaction) =>
  t?.pot_id ? `pot:${t.pot_id}` : t?.goal_id ? `goal:${t.goal_id}` : ''
const idIn = (place: string, prefix: string) =>
  place.startsWith(prefix) ? place.slice(prefix.length) : null

type Errors = Partial<Record<'amount' | 'description' | 'occurred_on', string>>

function validateTransaction(d: Draft): Errors {
  const errors: Errors = {}
  if (!d.amount.trim()) errors.amount = 'Quanto foi?'
  else if (parseMoney(d.amount) === null) errors.amount = 'Use um valor como 49,90.'
  if (!d.description.trim()) errors.description = 'Dê um nome ao lançamento.'
  if (!d.occurred_on) errors.occurred_on = 'Escolha o dia.'
  return errors
}

/** Criar ou editar uma entrada, saída ou reserva. Pagamento de conta é sempre saída. */
export function TransactionForm({
  transaction,
  initialType = 'saida',
  today,
  categories,
  goals,
  pots,
  onClose,
}: {
  transaction?: Transaction
  /** Tipo já escolhido ao criar. */
  initialType?: EntryType
  today: ISODate
  categories: FinanceCategories
  goals: FinancialGoal[]
  pots: SavingsPot[]
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<Draft>(() => ({
    type: transaction ? entryType(transaction) : initialType,
    move: transaction?.is_reserve ? transaction.kind : 'saida',
    amount: transaction ? moneyInput(transaction.amount) : '',
    description: transaction?.description ?? '',
    // A categoria de uma reserva é automática; não vira categoria de gasto ou receita.
    category: transaction?.is_reserve ? '' : (transaction?.category ?? ''),
    occurred_on: transaction?.occurred_on ?? today,
    notes: transaction?.notes ?? '',
    place: placeOf(transaction),
  }))
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const account = useAccountChoice(transaction && (transaction.account_id ?? null))
  const create = useCreateTransaction()
  const update = useUpdateTransaction()
  const remove = useDeleteTransaction()
  const toast = useToast()
  const saving = create.isPending || update.isPending
  const isBillPayment = Boolean(transaction?.bill_id)
  const isReserve = draft.type === 'reserva'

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
    const goalId = isReserve ? idIn(draft.place, 'goal:') : null
    const values = {
      kind: draft.type === 'reserva' ? draft.move : draft.type,
      amount: fromCents(parseMoney(draft.amount) ?? 0),
      description: draft.description.trim(),
      category: isReserve
        ? goalId
          ? GOAL_CATEGORY
          : RESERVE_CATEGORY
        : draft.category.trim() || null,
      occurred_on: draft.occurred_on,
      notes: draft.notes.trim() || null,
      is_reserve: isReserve,
      goal_id: goalId,
      pot_id: isReserve ? idIn(draft.place, 'pot:') : null,
      ...account.values,
    }
    try {
      if (transaction) {
        await update.mutateAsync({ id: transaction.id, changes: values })
        toast.show('Lançamento atualizado.')
      } else {
        await create.mutateAsync(values)
        toast.show(CREATED[draft.type])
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
          <Choice
            legend="Tipo"
            name={`${id}-type`}
            options={TYPES}
            value={draft.type}
            onChange={set('type')}
          />
        )}

        {isReserve && (
          <Choice
            legend="O que fazer"
            name={`${id}-move`}
            options={MOVES}
            value={draft.move}
            onChange={set('move')}
          />
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
            placeholder={PLACEHOLDER[draft.type]}
            className={field}
          />
        </Field>

        {isReserve ? (
          <Field id={`${id}-place`} label="Onde">
            <select
              id={`${id}-place`}
              value={draft.place}
              onChange={(e) => set('place')(e.target.value)}
              aria-describedby={`${id}-place-hint`}
              className={field}
            >
              <option value="">{NO_POT_NAME}</option>
              {pots.length > 0 && (
                <optgroup label="Cofrinhos">
                  {pots.map((p) => (
                    <option key={p.id} value={`pot:${p.id}`}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {goals.length > 0 && (
                <optgroup label="Metas">
                  {goals.map((g) => (
                    <option key={g.id} value={`goal:${g.id}`}>
                      {g.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {draft.place.startsWith('goal:') &&
                !goals.some((g) => `goal:${g.id}` === draft.place) && (
                  <option value={draft.place}>Meta arquivada</option>
                )}
            </select>
            <p id={`${id}-place-hint`} className="text-sm text-muted">
              Reserva não conta como entrada nem como saída.
            </p>
          </Field>
        ) : (
          <Field id={`${id}-category`} label="Categoria" optional>
            <input
              id={`${id}-category`}
              list={`${id}-categories`}
              value={draft.category}
              onChange={(e) => set('category')(e.target.value)}
              maxLength={60}
              placeholder={draft.type === 'entrada' ? 'Ex.: Salário' : 'Ex.: Alimentação'}
              className={field}
            />
            <datalist id={`${id}-categories`}>
              {(draft.type === 'entrada' ? categories.income : categories.expense).map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
        )}

        <AccountField id={`${id}-account`} choice={account} date={draft.occurred_on} />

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

function Choice<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string
  name: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm text-muted">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.value} className="cursor-pointer">
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="peer sr-only"
            />
            <span className="flex min-h-11 items-center rounded-xl border border-line px-4 text-sm peer-checked:border-plum peer-checked:bg-lilac-wash peer-checked:font-semibold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-plum">
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
