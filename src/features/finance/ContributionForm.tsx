import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { FinancialGoal, TransactionKind } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { formatBRL, fromCents, parseMoney } from './finance'
import { useCreateTransaction } from './hooks'

/** Categoria dos aportes e resgates, para aparecerem juntos nos lançamentos. */
export const GOAL_CATEGORY = 'Investimento'

type Errors = Partial<Record<'amount' | 'date', string>>

/**
 * Registra um aporte (saída do dia a dia para a meta) ou um resgate (entrada
 * de volta). Os dois viram lançamentos ligados à meta.
 */
export function ContributionForm({
  goal,
  suggested,
  today,
  onClose,
}: {
  goal: FinancialGoal
  /** Aporte mensal sugerido, para preencher como dica. */
  suggested: number | null
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  const [kind, setKind] = useState<TransactionKind>('saida')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState<string>(today)
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const create = useCreateTransaction()
  const toast = useToast()
  const isDeposit = kind === 'saida'

  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found: Errors = {}
    if (!amount.trim()) found.amount = isDeposit ? 'Quanto você guardou?' : 'Quanto você tirou?'
    else if (parseMoney(amount) === null) found.amount = 'Use um valor como 200,00.'
    if (!date) found.date = 'Escolha o dia.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    try {
      await create.mutateAsync({
        kind,
        amount: fromCents(parseMoney(amount) ?? 0),
        description: `${isDeposit ? 'Aporte' : 'Resgate'}: ${goal.name}`.slice(0, 200),
        category: GOAL_CATEGORY,
        occurred_on: date,
        goal_id: goal.id,
      })
      toast.show(isDeposit ? 'Aporte registrado. Mais perto da meta.' : 'Resgate registrado.')
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={`Movimentar ${goal.name}`} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <fieldset>
          <legend className="mb-1.5 text-sm text-muted">Tipo</legend>
          <div className="flex gap-2">
            {(['saida', 'entrada'] as TransactionKind[]).map((k) => (
              <label key={k} className="cursor-pointer">
                <input
                  type="radio"
                  name={`${id}-kind`}
                  value={k}
                  checked={kind === k}
                  onChange={() => setKind(k)}
                  className="peer sr-only"
                />
                <span className="flex min-h-11 items-center rounded-xl border border-line px-4 text-sm peer-checked:border-plum peer-checked:bg-lilac-wash peer-checked:font-semibold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-plum">
                  {k === 'saida' ? 'Aporte' : 'Resgate'}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <p className="text-sm text-muted">
          {isDeposit
            ? 'Entra como saída nos lançamentos do mês e soma na meta.'
            : 'Entra como entrada nos lançamentos do mês e sai da meta.'}
          {isDeposit && suggested !== null && ` Sugestão para este mês: ${formatBRL(suggested)}.`}
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={`${id}-amount`} label="Valor (R$)" error={errors.amount}>
            <input
              {...a11y('amount')}
              data-autofocus
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              maxLength={16}
              placeholder="0,00"
              className={field}
            />
          </Field>
          <Field id={`${id}-date`} label="Dia" error={errors.date}>
            <input
              {...a11y('date')}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={field}
            />
          </Field>
        </div>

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
            disabled={create.isPending}
            className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
          >
            {create.isPending ? 'Salvando…' : isDeposit ? 'Registrar aporte' : 'Registrar resgate'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
