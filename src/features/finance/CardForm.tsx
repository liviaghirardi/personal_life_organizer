import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { CreditCard } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import {
  fromCents,
  moneyInput,
  nextDueDate,
  parseBalance,
  parseMoney,
  parseMonthDay,
} from './finance'
import { useCreateCard, useDeleteCard, useUpdateCard } from './hooks'

type Draft = { name: string; closing: string; due: string; limit: string; cashback: string }
type Errors = Partial<Record<keyof Draft, string>>

const isDuplicate = (err: unknown) =>
  typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505'

/** Criar ou editar um cartão: nome, fechamento e vencimento da fatura. */
export function CardForm({
  card,
  dueDay = null,
  nextDue,
  today,
  onClose,
}: {
  card?: CreditCard
  /** Vencimento atual; null quando a fatura saiu da agenda. */
  dueDay?: number | null
  /** Próxima fatura se o vencimento mudar para o dia informado. */
  nextDue?: (dueDay: number) => ISODate
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<Draft>({
    name: card?.name ?? '',
    closing: card ? String(card.closing_day) : '',
    due: dueDay ? String(dueDay) : '',
    limit: card?.credit_limit ? moneyInput(card.credit_limit) : '',
    cashback: card?.cashback_balance ? moneyInput(card.cashback_balance) : '',
  })
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateCard()
  const update = useUpdateCard()
  const remove = useDeleteCard()
  const toast = useToast()
  const saving = create.isPending || update.isPending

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

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const closingDay = parseMonthDay(draft.closing)
    const newDue = parseMonthDay(draft.due)
    const found: Errors = {}
    if (!draft.name.trim()) found.name = 'Dê um nome ao cartão.'
    if (closingDay === null) found.closing = 'Um dia de 1 a 31.'
    if (newDue === null) found.due = 'Um dia de 1 a 31.'
    const limit = draft.limit.trim() ? parseMoney(draft.limit) : null
    if (draft.limit.trim() && limit === null)
      found.limit = 'Um valor como 2.500,00, ou deixe vazio.'
    const cashback = draft.cashback.trim() ? parseBalance(draft.cashback) : 0
    if (cashback === null || cashback < 0) found.cashback = 'Um valor como 35,90, ou deixe vazio.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first || closingDay === null || newDue === null || cashback === null) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const values = {
      name: draft.name.trim(),
      closingDay,
      dueDay: newDue,
      nextDue: card && nextDue ? nextDue(newDue) : nextDueDate(newDue, today),
      limit: limit === null ? null : fromCents(limit),
      cashback: fromCents(cashback),
    }
    try {
      if (card) {
        await update.mutateAsync({ id: card.id, input: values })
        toast.show('Cartão atualizado.')
      } else {
        await create.mutateAsync(values)
        toast.show('Cartão criado. A fatura já aparece na agenda todo mês.')
      }
      onClose()
    } catch (err) {
      if (isDuplicate(err)) {
        setErrors({ name: 'Você já tem um cartão com esse nome.' })
        document.getElementById(`${id}-name`)?.focus()
      } else {
        setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
      }
    }
  }

  async function onDelete() {
    if (!card) return
    try {
      await remove.mutateAsync(card.id)
      toast.show('Cartão excluído. Os pagamentos já feitos continuam nas saídas.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={card ? 'Editar cartão' : 'Novo cartão'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {card && dueDay === null && (
          <p className="rounded-xl bg-porcelain px-3 py-2 text-sm text-muted">
            A fatura deste cartão saiu da agenda. Informe o vencimento e salve para ela voltar.
          </p>
        )}
        <Field id={`${id}-name`} label="Nome" error={errors.name}>
          <input {...input('name')} data-autofocus maxLength={100} placeholder="Ex.: Cartão roxo" />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-closing`} label="Fatura fecha no dia" error={errors.closing}>
            <input {...input('closing')} inputMode="numeric" maxLength={2} placeholder="Ex.: 3" />
          </Field>
          <Field id={`${id}-due`} label="Fatura vence no dia" error={errors.due}>
            <input {...input('due')} inputMode="numeric" maxLength={2} placeholder="Ex.: 10" />
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-limit`} label="Limite (R$, opcional)" error={errors.limit}>
            <input {...input('limit')} inputMode="decimal" placeholder="Ex.: 2.500,00" />
          </Field>
          <Field
            id={`${id}-cashback`}
            label="Cashback acumulado (R$, opcional)"
            error={errors.cashback}
          >
            <input {...input('cashback')} inputMode="decimal" placeholder="Ex.: 35,90" />
          </Field>
        </div>
        <p className="text-sm text-muted">
          Copie o cashback do app do cartão quando quiser atualizar. Ele só entra na fatura ou na
          conta quando você resgatar.
        </p>
        <p className="text-sm text-muted">
          Não precisa do número do cartão. O fechamento serve para saber em qual fatura cada compra
          entra.
        </p>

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
              Excluir o cartão {card?.name} e todas as compras dele? Os pagamentos de fatura já
              feitos continuam nas saídas.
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
            {card && (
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
