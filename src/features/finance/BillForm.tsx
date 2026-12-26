import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { RecurringBill } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { fromCents, moneyInput, nextDueDate, parseMoney, shortDate } from './finance'
import { useCreateBill, useDeleteBill, useUpdateBill } from './hooks'

type Draft = { name: string; amount: string; dueDay: string; category: string; remindDays: string }
type Errors = Partial<Record<'name' | 'amount' | 'dueDay', string>>

const REMIND_OPTIONS = [
  { value: '0', label: 'No dia' },
  { value: '1', label: '1 dia antes' },
  { value: '3', label: '3 dias antes' },
  { value: '7', label: '1 semana antes' },
]

function parseDueDay(text: string): number | null {
  const n = Number(text.trim())
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null
}

function validate(d: Draft): Errors {
  const errors: Errors = {}
  if (!d.name.trim()) errors.name = 'Dê um nome à conta.'
  if (!d.amount.trim()) errors.amount = 'Quanto costuma vir?'
  else if (parseMoney(d.amount) === null) errors.amount = 'Use um valor como 49,90.'
  if (parseDueDay(d.dueDay) === null) errors.dueDay = 'Um dia de 1 a 31.'
  return errors
}

function isDuplicate(err: unknown) {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505'
}

/** Criar ou editar uma conta fixa mensal (vira item na agenda). */
export function BillForm({
  bill,
  today,
  categories,
  onClose,
}: {
  bill?: RecurringBill
  today: ISODate
  categories: string[]
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<Draft>(() => ({
    name: bill?.name ?? '',
    amount: bill ? moneyInput(bill.amount) : '',
    dueDay: bill ? String(bill.due_day) : '',
    category: bill?.category ?? '',
    remindDays: '1',
  }))
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateBill()
  const update = useUpdateBill()
  const remove = useDeleteBill()
  const toast = useToast()
  const saving = create.isPending || update.isPending

  const set = (key: keyof Draft) => (value: string) => {
    setDraft((d) => ({ ...d, [key]: value }))
    // O erro do campo some assim que ele é editado.
    setErrors((e) => (key in e ? { ...e, [key]: undefined } : e))
  }
  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  const dueDay = parseDueDay(draft.dueDay)
  const nextDue = dueDay ? nextDueDate(dueDay, today) : null

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found = validate(draft)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first || !dueDay || !nextDue) {
      if (first) document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const input = {
      name: draft.name.trim(),
      amount: fromCents(parseMoney(draft.amount) ?? 0),
      dueDay,
      category: draft.category.trim() || null,
    }
    try {
      if (bill) {
        await update.mutateAsync({
          id: bill.id,
          input: { ...input, nextDue: dueDay !== bill.due_day ? nextDue : undefined },
        })
        toast.show('Conta atualizada.')
      } else {
        await create.mutateAsync({
          ...input,
          firstDue: nextDue,
          remindDays: Number(draft.remindDays),
        })
        toast.show('Conta criada. Ela já aparece na agenda todo mês.')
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
    if (!bill) return
    try {
      await remove.mutateAsync(bill.id)
      toast.show('Conta excluída. Os pagamentos já feitos continuam nos lançamentos.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={bill ? 'Editar conta fixa' : 'Nova conta fixa'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field id={`${id}-name`} label="Nome" error={errors.name}>
          <input
            {...a11y('name')}
            data-autofocus
            value={draft.name}
            onChange={(e) => set('name')(e.target.value)}
            maxLength={200}
            placeholder="Ex.: Mensalidade da faculdade, Celular"
            className={field}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={`${id}-amount`} label="Valor (R$)" error={errors.amount}>
            <input
              {...a11y('amount')}
              inputMode="decimal"
              value={draft.amount}
              onChange={(e) => set('amount')(e.target.value)}
              maxLength={16}
              placeholder="0,00"
              className={field}
            />
          </Field>
          <Field id={`${id}-dueDay`} label="Vence todo dia" error={errors.dueDay}>
            <input
              {...a11y('dueDay')}
              aria-describedby={
                errors.dueDay ? `${id}-dueDay-error` : nextDue ? `${id}-dueDay-hint` : undefined
              }
              inputMode="numeric"
              value={draft.dueDay}
              onChange={(e) => set('dueDay')(e.target.value)}
              maxLength={2}
              placeholder="Ex.: 10"
              className={field}
            />
            {nextDue && !errors.dueDay && (
              <p id={`${id}-dueDay-hint`} className="text-sm text-muted">
                {bill && dueDay === bill.due_day
                  ? `Próximo vencimento: ${shortDate(nextDue)}.`
                  : `Primeiro vencimento: ${shortDate(nextDue)}.`}
                {dueDay && dueDay >= 29 && ' Nos meses mais curtos, no último dia.'}
              </p>
            )}
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={`${id}-category`} label="Categoria" optional>
            <input
              id={`${id}-category`}
              list={`${id}-categories`}
              value={draft.category}
              onChange={(e) => set('category')(e.target.value)}
              maxLength={60}
              placeholder="Ex.: Contas"
              className={field}
            />
            <datalist id={`${id}-categories`}>
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          {!bill && (
            <Field id={`${id}-remind`} label="Lembrar">
              <select
                id={`${id}-remind`}
                value={draft.remindDays}
                onChange={(e) => set('remindDays')(e.target.value)}
                className={field}
              >
                {REMIND_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>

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
              Excluir a conta e tirá-la da agenda? Os pagamentos já feitos continuam nos
              lançamentos.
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
            {bill ? (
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
