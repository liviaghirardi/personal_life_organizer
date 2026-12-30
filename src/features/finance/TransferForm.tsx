import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { AccountTransfer, BankAccount } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { fromCents, moneyInput, parseMoney, shortDate } from './finance'
import { useCreateTransfer, useDeleteTransfer, useUpdateTransfer } from './hooks'

type Draft = { from: string; to: string; amount: string; date: string; notes: string }
type Errors = Partial<Record<keyof Draft, string>>

/** Transferir entre contas: muda os dois saldos, sem contar como entrada nem saída. */
export function TransferForm({
  transfer,
  accounts,
  today,
  onClose,
}: {
  transfer?: AccountTransfer
  accounts: BankAccount[]
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<Draft>(() => {
    const from = accounts.find((a) => a.is_default) ?? accounts[0]
    return {
      from: transfer ? (transfer.from_account_id ?? '') : (from?.id ?? ''),
      to: transfer
        ? (transfer.to_account_id ?? '')
        : (accounts.find((a) => a.id !== from?.id)?.id ?? ''),
      amount: transfer ? moneyInput(transfer.amount) : '',
      date: transfer?.occurred_on ?? today,
      notes: transfer?.notes ?? '',
    }
  })
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const create = useCreateTransfer()
  const update = useUpdateTransfer()
  const remove = useDeleteTransfer()
  const toast = useToast()
  const busy = create.isPending || update.isPending || remove.isPending

  /** Contas cujo saldo começa depois do dia escolhido: a transferência não muda o saldo delas. */
  const early = accounts.filter(
    (a) => (a.id === draft.from || a.id === draft.to) && draft.date && draft.date < a.starting_on,
  )

  const input = (key: keyof Draft) => ({
    id: `${id}-${key}`,
    value: draft[key],
    onChange: (e: { target: { value: string } }) => {
      const { value } = e.target
      setDraft((d) => ({ ...d, [key]: value }))
      setErrors((all) => ({ ...all, [key]: undefined }))
    },
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
    className: field,
  })
  const options = (original: string | null | undefined) => (
    <>
      {transfer && original === null && <option value="">Conta fora do LUNÉ</option>}
      {accounts.map((a) => (
        <option key={a.id} value={a.id}>
          {a.name}
        </option>
      ))}
    </>
  )

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const cents = parseMoney(draft.amount)
    const found: Errors = {}
    if (draft.from === draft.to) found.to = 'Escolha outra conta.'
    if (!draft.amount.trim()) found.amount = 'Quanto você transferiu?'
    else if (cents === null) found.amount = 'Use um valor como 200,00.'
    if (!draft.date) found.date = 'Escolha o dia.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first || cents === null) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const values = {
      from_account_id: draft.from || null,
      to_account_id: draft.to || null,
      amount: fromCents(cents),
      occurred_on: draft.date,
      notes: draft.notes.trim() || null,
    }
    try {
      if (transfer) await update.mutateAsync({ id: transfer.id, changes: values })
      else await create.mutateAsync(values)
      toast.show(transfer ? 'Transferência atualizada.' : 'Transferência registrada.')
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  async function onDelete() {
    if (!transfer) return
    try {
      await remove.mutateAsync(transfer.id)
      toast.show('Transferência excluída. Os saldos voltaram ao que eram.')
      onClose()
    } catch {
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }
  const [confirming, setConfirming] = useState(false)

  return (
    <Dialog title={transfer ? 'Editar transferência' : 'Nova transferência'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <p className="text-sm text-muted">Não conta como entrada nem como saída.</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-from`} label="Sai de">
            <select {...input('from')}>{options(transfer?.from_account_id)}</select>
          </Field>
          <Field id={`${id}-to`} label="Entra em" error={errors.to}>
            <select {...input('to')}>{options(transfer?.to_account_id)}</select>
          </Field>
          <Field id={`${id}-amount`} label="Valor (R$)" error={errors.amount}>
            <input
              {...input('amount')}
              data-autofocus
              inputMode="decimal"
              maxLength={16}
              placeholder="0,00"
            />
          </Field>
          <Field id={`${id}-date`} label="Dia" error={errors.date}>
            <input {...input('date')} type="date" />
          </Field>
        </div>
        {early.map((a) => (
          <p key={a.id} className="text-sm text-muted">
            O saldo de {a.name} começa em {shortDate(a.starting_on)} e não muda com esta
            transferência.
          </p>
        ))}
        <Field id={`${id}-notes`} label="Observações" optional>
          <input {...input('notes')} maxLength={2000} />
        </Field>

        {serverError && (
          <p role="alert" className="text-sm text-plum">
            {serverError}
          </p>
        )}

        {confirming ? (
          <div
            role="group"
            aria-label="Confirmar exclusão"
            className="flex flex-col gap-3 rounded-xl border border-rose-dust/60 bg-rose-dust/10 p-3"
          >
            <p className="text-sm">Excluir esta transferência? Os dois saldos são desfeitos.</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="min-h-11 rounded-xl px-4 text-sm"
              >
                Manter
              </button>
              <button
                type="button"
                onClick={onDelete}
                disabled={busy}
                className="min-h-11 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
              >
                Excluir
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {transfer && (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="mr-auto flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-plum hover:bg-rose-dust/15"
              >
                <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
                Excluir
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
              {create.isPending || update.isPending ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        )}
      </form>
    </Dialog>
  )
}
