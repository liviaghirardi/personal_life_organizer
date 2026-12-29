import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { WishlistItem } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { fromCents, moneyInput, parseMoney } from './finance'
import { usePurchaseWishlistItem } from './hooks'

type Errors = Partial<Record<'amount' | 'date', string>>

/** "Comprei": tira da wishlist e, se quiser, lança a saída no Financeiro. */
export function PurchaseForm({
  item,
  today,
  onClose,
}: {
  item: WishlistItem
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  const [register, setRegister] = useState(true)
  const [amount, setAmount] = useState(() => moneyInput(item.price))
  const [date, setDate] = useState<string>(today)
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const purchase = usePurchaseWishlistItem()
  const toast = useToast()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found: Errors = {}
    const cents = parseMoney(amount)
    if (register) {
      if (!cents) found.amount = 'Use um valor como 350,00.'
      if (!date) found.date = 'Quando foi a compra?'
    }
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    try {
      await purchase.mutateAsync({
        id: item.id,
        expense: register ? { amount: fromCents(cents ?? 0), on: date } : null,
      })
      toast.show(register ? 'Compra registrada e lançada nas saídas.' : 'Compra registrada.')
      onClose()
    } catch {
      setServerError('Não deu para registrar agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={`Comprei: ${item.name}`} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={register}
            onChange={(e) => setRegister(e.target.checked)}
            className="size-5 accent-plum"
          />
          <span>Lançar a saída no Financeiro, em Compras</span>
        </label>
        {register && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id={`${id}-amount`} label="Quanto pagou (R$)" error={errors.amount}>
              <input
                id={`${id}-amount`}
                aria-invalid={errors.amount ? true : undefined}
                aria-describedby={errors.amount ? `${id}-amount-error` : undefined}
                data-autofocus
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                maxLength={16}
                className={field}
              />
            </Field>
            <Field id={`${id}-date`} label="Data" error={errors.date}>
              <input
                id={`${id}-date`}
                aria-invalid={errors.date ? true : undefined}
                aria-describedby={errors.date ? `${id}-date-error` : undefined}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={field}
              />
            </Field>
          </div>
        )}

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
            disabled={purchase.isPending}
            className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
          >
            {purchase.isPending ? 'Registrando…' : 'Registrar compra'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
