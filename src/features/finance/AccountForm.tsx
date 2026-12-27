import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { BankAccount } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { fromCents, moneyInput, parseBalance, toCents } from './finance'
import { useCreateAccount, useDeleteAccount, useUpdateAccount } from './hooks'

type Errors = { name?: string; balance?: string }

const isDuplicate = (err: unknown) =>
  typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505'

/** Criar uma conta com o saldo de hoje, ou corrigir o nome e o saldo. */
export function AccountForm({
  account,
  balance = 0,
  today,
  onClose,
}: {
  account?: BankAccount
  /** Saldo atual, para corrigir a diferença. */
  balance?: number
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  const [name, setName] = useState(account?.name ?? '')
  const [amount, setAmount] = useState(account ? moneyInput(balance) : '')
  const [main, setMain] = useState(account?.is_default ?? false)
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateAccount()
  const update = useUpdateAccount()
  const remove = useDeleteAccount()
  const toast = useToast()
  const saving = create.isPending || update.isPending

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const cents = parseBalance(amount)
    const found: Errors = {}
    if (!name.trim()) found.name = 'Dê um nome à conta.'
    if (!amount.trim()) found.balance = 'Quanto há nela hoje?'
    else if (cents === null) found.balance = 'Use um valor como 1.250,00 ou -80,00.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first || cents === null) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    try {
      if (account) {
        // Só a diferença entra no valor inicial: os lançamentos continuam contando.
        const starting = toCents(account.starting_amount) + cents - toCents(balance)
        await update.mutateAsync({
          id: account.id,
          changes: {
            name: name.trim(),
            starting_amount: fromCents(starting),
            ...(main && !account.is_default && { is_default: true }),
          },
        })
        toast.show('Conta atualizada.')
      } else {
        await create.mutateAsync({
          name: name.trim(),
          starting_amount: fromCents(cents),
          starting_on: today,
          is_default: main,
        })
        toast.show('Conta criada.')
      }
      onClose()
    } catch (err) {
      if (isDuplicate(err)) {
        setErrors({ name: 'Você já tem uma conta com esse nome.' })
        document.getElementById(`${id}-name`)?.focus()
      } else {
        setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
      }
    }
  }

  async function onDelete() {
    if (!account) return
    try {
      await remove.mutateAsync(account.id)
      toast.show('Conta excluída. Os lançamentos continuam, sem conta.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={account ? 'Editar conta bancária' : 'Nova conta bancária'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field id={`${id}-name`} label="Nome" error={errors.name}>
          <input
            id={`${id}-name`}
            data-autofocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? `${id}-name-error` : undefined}
            maxLength={100}
            placeholder="Ex.: Banco, carteira"
            className={field}
          />
        </Field>
        <Field id={`${id}-balance`} label="Saldo hoje (R$)" error={errors.balance}>
          <input
            id={`${id}-balance`}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-invalid={errors.balance ? true : undefined}
            aria-describedby={errors.balance ? `${id}-balance-error` : `${id}-balance-hint`}
            maxLength={17}
            placeholder="0,00"
            className={field}
          />
          <p id={`${id}-balance-hint`} className="text-sm text-muted">
            {account
              ? 'Mude só se estiver diferente do banco. O ajuste não vira lançamento.'
              : 'Sem contar o que está nos cofrinhos. Os lançamentos já registrados não mudam este valor.'}
          </p>
        </Field>
        {account?.is_default ? (
          <p className="text-sm text-muted">
            Esta é a conta principal: já vem escolhida nos lançamentos e é usada nos pagamentos
            concluídos pela agenda.
          </p>
        ) : (
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={main}
              onChange={(e) => setMain(e.target.checked)}
              className="size-4 accent-plum"
            />
            Usar como conta principal
          </label>
        )}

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
              Excluir a conta {account?.name}? Os lançamentos dela continuam, sem conta, e o saldo
              das outras não muda.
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
          <div className="flex flex-wrap items-center justify-end gap-2">
            {account && (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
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
              disabled={saving}
              className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
            >
              {saving ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        )}
      </form>
    </Dialog>
  )
}
