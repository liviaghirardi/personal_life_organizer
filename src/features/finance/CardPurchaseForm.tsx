import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { CardPurchase, CreditCard } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import {
  addMonths,
  CARD_ENTRY_LABELS,
  type CardEntryKind,
  formatBRL,
  fromCents,
  installmentAmount,
  invoiceMonthFor,
  MAX_INSTALLMENTS,
  moneyInput,
  monthLabel,
  monthOf,
  parseMoney,
} from './finance'
import { useCreateCardPurchase, useDeleteCardPurchase, useUpdateCardPurchase } from './hooks'

type Draft = {
  kind: CardEntryKind
  cardId: string
  amount: string
  installments: string
  date: string
  description: string
  category: string
  /** Fatura escolhida à mão; vazio segue o fechamento do cartão. */
  invoice: string
}
type Errors = Partial<Record<'amount' | 'installments' | 'date' | 'description', string>>

/** Registrar uma compra no cartão: só acompanha, não entra nas saídas. */
export function CardPurchaseForm({
  purchase,
  cards,
  cardId,
  today,
  categories,
  onClose,
}: {
  purchase?: CardPurchase
  /** Cartões com o dia de vencimento da fatura. */
  cards: (CreditCard & { dueDay: number | null })[]
  /** Cartão já escolhido ao criar. */
  cardId?: string
  today: ISODate
  categories: string[]
  onClose: () => void
}) {
  const id = useId()
  const suggested = (card: string, date: string) => {
    const found = cards.find((c) => c.id === card)
    return found && date ? invoiceMonthFor(date, found.closing_day, found.dueDay) : null
  }
  const [draft, setDraft] = useState<Draft>(() => {
    const invoice = purchase ? monthOf(purchase.first_invoice) : ''
    return {
      kind: (purchase?.kind as CardEntryKind | undefined) ?? 'compra',
      cardId: purchase?.card_id ?? cardId ?? cards[0]?.id ?? '',
      amount: purchase ? moneyInput(Math.abs(purchase.amount)) : '',
      installments: String(purchase?.installments ?? 1),
      date: purchase?.purchased_on ?? today,
      description: purchase?.description ?? '',
      category: purchase?.category ?? '',
      invoice:
        purchase && invoice !== suggested(purchase.card_id, purchase.purchased_on) ? invoice : '',
    }
  })
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const create = useCreateCardPurchase()
  const update = useUpdateCardPurchase()
  const remove = useDeleteCardPurchase()
  const toast = useToast()
  const busy = create.isPending || update.isPending || remove.isPending

  const input = (key: keyof Draft) => ({
    id: `${id}-${key}`,
    value: draft[key],
    onChange: (e: { target: { value: string } }) => {
      const { value } = e.target
      setDraft((d) => ({ ...d, [key]: value }))
      setErrors((all) => ({ ...all, [key]: undefined }))
    },
    'aria-invalid': errors[key as keyof Errors] ? true : undefined,
    'aria-describedby': errors[key as keyof Errors] ? `${id}-${key}-error` : undefined,
    className: field,
  })

  const cents = parseMoney(draft.amount)
  const isPurchase = draft.kind === 'compra'
  const count = isPurchase ? Number(draft.installments) : 1
  const validCount = Number.isInteger(count) && count >= 1 && count <= MAX_INSTALLMENTS
  const auto = suggested(draft.cardId, draft.date) ?? monthOf(today)
  const invoice = draft.invoice || auto
  const options = [...new Set([addMonths(auto, -1), auto, addMonths(auto, 1), invoice])].sort()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found: Errors = {}
    if (!draft.amount.trim()) found.amount = isPurchase ? 'Quanto foi a compra?' : 'Quanto voltou?'
    else if (cents === null) found.amount = 'Use um valor como 49,90.'
    if (!validCount) found.installments = `De 1 a ${MAX_INSTALLMENTS} parcelas.`
    else if (cents !== null && cents < count) found.installments = 'Parcelas demais para o valor.'
    if (!draft.date) found.date = 'Escolha o dia.'
    if (!draft.description.trim()) found.description = 'Dê um nome.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first || cents === null) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const values = {
      card_id: draft.cardId,
      kind: draft.kind,
      amount: fromCents(isPurchase ? cents : -cents),
      installments: count,
      purchased_on: draft.date,
      description: draft.description.trim(),
      category: draft.category.trim() || null,
      first_invoice: `${invoice}-01`,
    }
    try {
      if (purchase) await update.mutateAsync({ id: purchase.id, changes: values })
      else await create.mutateAsync(values)
      toast.show(
        `${purchase ? 'Atualizado' : isPurchase ? 'Compra registrada' : 'Crédito registrado'} na fatura de ${monthLabel(invoice)}.`,
      )
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  async function onDelete() {
    if (!purchase) return
    try {
      await remove.mutateAsync(purchase.id)
      toast.show(isPurchase ? 'Compra excluída.' : 'Crédito excluído.')
      onClose()
    } catch {
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }
  const [confirming, setConfirming] = useState(false)

  return (
    <Dialog
      title={
        purchase
          ? purchase.kind === 'compra'
            ? 'Editar compra'
            : 'Editar crédito'
          : 'Nova compra no cartão'
      }
      onClose={onClose}
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          {isPurchase
            ? 'Entra na fatura e no orçamento da categoria. Só o pagamento da fatura conta como saída.'
            : 'Abate o valor da fatura.'}
        </p>
        <Field id={`${id}-kind`} label="Tipo">
          <select {...input('kind')}>
            {Object.entries(CARD_ENTRY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        {cards.length > 1 && (
          <Field id={`${id}-cardId`} label="Cartão">
            <select {...input('cardId')}>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field id={`${id}-description`} label="Descrição" error={errors.description}>
          <input
            {...input('description')}
            data-autofocus
            maxLength={200}
            placeholder="Ex.: Mercado, fone de ouvido"
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            id={`${id}-amount`}
            label={isPurchase ? 'Valor total (R$)' : 'Valor (R$)'}
            error={errors.amount}
          >
            <input {...input('amount')} inputMode="decimal" maxLength={16} placeholder="0,00" />
          </Field>
          {isPurchase && (
            <Field id={`${id}-installments`} label="Parcelas" error={errors.installments}>
              <input {...input('installments')} inputMode="numeric" maxLength={2} />
              {cents !== null && validCount && count > 1 && cents >= count && (
                <p className="text-sm text-muted">
                  {count}x de {formatBRL(installmentAmount(fromCents(cents), count, 2))}
                </p>
              )}
            </Field>
          )}
          <Field id={`${id}-date`} label={isPurchase ? 'Dia da compra' : 'Dia'} error={errors.date}>
            <input {...input('date')} type="date" />
          </Field>
          <Field id={`${id}-invoice`} label={count > 1 ? 'Primeira fatura' : 'Fatura'}>
            <select {...input('invoice')} value={invoice}>
              {options.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field id={`${id}-category`} label="Categoria" optional>
          <input
            {...input('category')}
            list={`${id}-categories`}
            maxLength={60}
            placeholder="Ex.: Alimentação"
          />
          <datalist id={`${id}-categories`}>
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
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
            <p className="text-sm">
              {count > 1
                ? 'Excluir a compra e todas as parcelas?'
                : isPurchase
                  ? 'Excluir esta compra?'
                  : 'Excluir este crédito?'}
            </p>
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
            {purchase && (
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
