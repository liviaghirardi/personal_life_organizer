import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { FinancialGoal, SavingsPot, TransactionKind } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { AccountField } from './AccountField'
import {
  formatBRL,
  fromCents,
  GOAL_CATEGORY,
  NO_POT_NAME,
  parseMoney,
  RESERVE_CATEGORY,
} from './finance'
import { useAccountChoice, useCreateTransaction } from './hooks'

/** Para onde vai (ou de onde sai) o dinheiro: uma meta, um cofrinho ou nenhum deles. */
export type ReserveTarget =
  /** `suggested`: aporte mensal sugerido, para mostrar como dica. */
  | { kind: 'goal'; goal: FinancialGoal; suggested: number | null }
  | { kind: 'pot'; pot: SavingsPot | null }

const WORDS = {
  goal: {
    saida: {
      tab: 'Aporte',
      action: 'Registrar aporte',
      done: 'Aporte registrado. Mais perto da meta.',
    },
    entrada: { tab: 'Resgate', action: 'Registrar resgate', done: 'Resgate registrado.' },
  },
  pot: {
    saida: { tab: 'Guardar', action: 'Guardar dinheiro', done: 'Guardado no cofrinho.' },
    entrada: { tab: 'Retirar', action: 'Retirar dinheiro', done: 'Retirada registrada.' },
  },
}

type Errors = Partial<Record<'amount' | 'date', string>>

/**
 * Guarda ou retira dinheiro de uma meta ou de um cofrinho. Vira um lançamento
 * de reserva, que não conta como saída nem como entrada.
 */
export function ContributionForm({
  target,
  today,
  onClose,
}: {
  target: ReserveTarget
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  const [kind, setKind] = useState<TransactionKind>('saida')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState<string>(today)
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const account = useAccountChoice()
  const create = useCreateTransaction()
  const toast = useToast()
  const isDeposit = kind === 'saida'
  const isGoal = target.kind === 'goal'
  const name = isGoal ? target.goal.name : (target.pot?.name ?? NO_POT_NAME)
  const suggested = isGoal ? target.suggested : null
  const words = WORDS[target.kind]
  const label = isGoal ? words[kind].tab : isDeposit ? 'Guardado' : 'Retirado'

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
        description: `${label}: ${name}`.slice(0, 200),
        category: isGoal ? GOAL_CATEGORY : RESERVE_CATEGORY,
        occurred_on: date,
        is_reserve: true,
        goal_id: isGoal ? target.goal.id : null,
        pot_id: isGoal ? null : (target.pot?.id ?? null),
        ...account.values,
      })
      toast.show(words[kind].done)
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={`Movimentar ${name}`} onClose={onClose}>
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
                  {words[k].tab}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <p className="text-sm text-muted">
          {isDeposit
            ? 'Conta como reserva, não como saída. O valor sai do saldo do mês.'
            : 'O valor volta para o saldo do mês, sem contar como entrada.'}
          {isDeposit && suggested !== null && ` Sugestão para este mês: ${formatBRL(suggested)}.`}
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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

        <AccountField
          id={`${id}-account`}
          label={isDeposit ? 'Sai da conta' : 'Volta para a conta'}
          choice={account}
          date={date}
        />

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
            {create.isPending ? 'Salvando…' : words[kind].action}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
