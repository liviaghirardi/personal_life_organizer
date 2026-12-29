import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { AccountField } from './AccountField'
import { type DueBill, fromCents, moneyInput, parseMoney, shortDate } from './finance'
import { useAccountChoice, useCreateTransaction } from './hooks'

/** Registrar o pagamento de um vencimento, com o valor e o dia de verdade. */
export function PayForm({
  due,
  today,
  onClose,
}: {
  due: DueBill
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  const [amount, setAmount] = useState(() => moneyInput(due.amount))
  const [date, setDate] = useState<string>(today)
  const [errors, setErrors] = useState<{ amount?: string; date?: string }>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const account = useAccountChoice()
  const pay = useCreateTransaction()
  const toast = useToast()

  const a11y = (key: 'amount' | 'date') => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const cents = parseMoney(amount)
    const found: typeof errors = {}
    if (cents === null) found.amount = 'Use um valor como 49,90.'
    if (!date) found.date = 'Escolha o dia.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first || cents === null) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    try {
      await pay.mutateAsync({
        kind: 'saida',
        amount: fromCents(cents),
        description: due.bill.name,
        category: due.bill.category,
        occurred_on: date,
        bill_id: due.bill.id,
        bill_due_on: due.dueOn,
        ...account.values,
      })
      toast.show('Conta paga. Uma coisa a menos para lembrar.')
      onClose()
    } catch {
      setServerError('Não deu para registrar agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={`Pagar ${due.bill.name}`} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          Vencimento em {shortDate(due.dueOn)}. O pagamento entra nas saídas do dia escolhido.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-amount`} label="Valor pago (R$)" error={errors.amount}>
            <input
              {...a11y('amount')}
              data-autofocus
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              maxLength={16}
              className={field}
            />
          </Field>
          <Field id={`${id}-date`} label="Pago em" error={errors.date}>
            <input
              {...a11y('date')}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={field}
            />
          </Field>
        </div>
        <AccountField id={`${id}-account`} label="Pago com" choice={account} date={date} />
        {serverError && (
          <p role="alert" className="text-sm text-plum">
            {serverError}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={pay.isPending}
            className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
          >
            {pay.isPending ? 'Salvando…' : 'Marcar como paga'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
