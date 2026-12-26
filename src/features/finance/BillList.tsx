import { CalendarClock, CreditCard, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { ISODate } from '../../lib/dates'
import type { RecurringBill } from '../../lib/db'
import { useToast } from '../../ui/useToast'
import {
  BILL_STATUS_LABELS,
  type BillStatus,
  billMeta,
  type DueBill,
  formatBRL,
  monthOf,
} from './finance'
import { useDeleteTransaction } from './hooks'
import { PayForm } from './PayForm'
import { PlanForm } from './PlanForm'

const STATUS_STYLE: Record<BillStatus, string> = {
  paga: 'bg-sage text-deep-aubergine',
  atrasada: 'bg-rose-dust text-deep-aubergine',
  hoje: 'bg-butter text-deep-aubergine',
  'a-vencer': 'bg-lilac-wash text-plum',
}

/** Vencimentos em lista: pagar, desfazer, prever a data e editar. */
export function BillList({
  bills,
  today,
  onEdit,
}: {
  bills: DueBill[]
  today: ISODate
  /** Sem onEdit, a lista já está na tela do cartão. */
  onEdit?: (bill: RecurringBill) => void
}) {
  const [dialog, setDialog] = useState<{ kind: 'pay' | 'plan'; due: DueBill } | null>(null)
  const unpay = useDeleteTransaction()
  const toast = useToast()

  async function onUnpay(b: DueBill) {
    if (!b.payment) return
    try {
      await unpay.mutateAsync(b.payment.id)
      toast.show('Pagamento desfeito.')
    } catch {
      toast.show('Não deu para desfazer agora. Tente de novo.')
    }
  }

  return (
    <>
      <ul className="mt-2">
        {bills.map((b) => (
          <li
            key={`${b.bill.id}|${b.dueOn}`}
            aria-label={b.bill.name}
            className="flex flex-wrap items-center gap-3 border-b border-line-soft py-3 last:border-b-0"
          >
            <div className="min-w-40 flex-1">
              <p className="break-words">{b.bill.name}</p>
              <p className="text-sm text-muted">{billMeta(b)}</p>
            </div>
            <p className="font-medium">{formatBRL(b.payment?.amount ?? b.amount)}</p>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_STYLE[b.status]}`}
            >
              {BILL_STATUS_LABELS[b.status]}
            </span>
            <div className="flex gap-1">
              {b.payment ? (
                <button
                  type="button"
                  onClick={() => void onUnpay(b)}
                  disabled={unpay.isPending}
                  aria-label={`Desfazer pagamento de ${b.bill.name}`}
                  className="min-h-11 rounded-xl px-3 text-sm text-plum hover:bg-porcelain disabled:opacity-60"
                >
                  Desfazer
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setDialog({ kind: 'pay', due: b })}
                    aria-label={`Pagar ${b.bill.name}`}
                    className="min-h-11 rounded-xl border border-line px-4 text-sm hover:border-soft-lilac"
                  >
                    Pagar
                  </button>
                  <button
                    type="button"
                    onClick={() => setDialog({ kind: 'plan', due: b })}
                    aria-label={`Data prevista para pagar ${b.bill.name}`}
                    title="Data prevista"
                    className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
                  >
                    <CalendarClock size={16} strokeWidth={1.6} aria-hidden="true" />
                  </button>
                </>
              )}
              {onEdit &&
                (b.bill.card_id ? (
                  <Link
                    to={`/financeiro/cartoes?mes=${monthOf(b.dueOn)}`}
                    aria-label={`Ver compras: ${b.bill.name}`}
                    className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
                  >
                    <CreditCard size={16} strokeWidth={1.6} aria-hidden="true" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => onEdit(b.bill)}
                    aria-label={`Editar ${b.bill.name}`}
                    className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
                  >
                    <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
                  </button>
                ))}
            </div>
          </li>
        ))}
      </ul>
      {dialog?.kind === 'pay' && (
        <PayForm due={dialog.due} today={today} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'plan' && (
        <PlanForm due={dialog.due} today={today} onClose={() => setDialog(null)} />
      )}
    </>
  )
}
