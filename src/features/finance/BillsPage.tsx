import { ArrowLeft, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { todayISO } from '../../lib/dates'
import type { RecurringBill, RecurringBillWithItem } from '../../lib/db'
import { BillForm } from './BillForm'
import { BillList } from './BillList'
import {
  billsOfMonth,
  billTotals,
  financeCategories,
  formatBRL,
  monthOf,
  overdueBills,
  sumMoney,
} from './finance'
import {
  useBillPayments,
  useBillPlans,
  useBills,
  useBudgets,
  useCardPurchases,
  useMonthParam,
  useMonthTransactions,
} from './hooks'
import { MonthNav } from './parts'

const card = 'rounded-card border border-line bg-surface p-5'

/** Contas a pagar: vencimentos do mês, atrasadas e a lista de contas fixas. */
export function BillsPage() {
  const [today] = useState(() => todayISO())
  const [month, setMonth] = useMonthParam(today)
  const bills = useBills()
  const payments = useBillPayments()
  const plans = useBillPlans()
  const purchases = useCardPurchases(month, today)
  // Só para sugerir as categorias já usadas.
  const transactions = useMonthTransactions(month)
  const budgets = useBudgets()
  const [dialog, setDialog] = useState<{ bill?: RecurringBill; oneOff: boolean } | null>(null)
  const edit = (bill: RecurringBill) => setDialog({ bill, oneOff: bill.due_day === null })

  const queries = [bills, payments, plans, purchases]
  const loading = queries.some((q) => q.isPending)
  const failed = queries.some((q) => q.isError)

  const all = bills.data ?? []
  const paid = payments.data ?? []
  const due = billsOfMonth(all, paid, month, today, plans.data ?? [], purchases.data ?? [])
  const overdue =
    month === monthOf(today)
      ? overdueBills(all, paid, today, plans.data ?? [], purchases.data ?? [])
      : []
  const totals = billTotals(due)
  const fixed = all.filter((b) => b.due_day !== null && !b.card_id)
  const undated = all.filter(
    (b) => b.due_day === null && !b.item?.date && !paid.some((p) => p.bill_id === b.id),
  )

  return (
    <section aria-labelledby="contas-pagina-titulo" className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <Link
            to={`/financeiro?mes=${month}`}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-plum"
          >
            <ArrowLeft size={16} strokeWidth={1.8} aria-hidden="true" />
            Financeiro
          </Link>
          <h1
            id="contas-pagina-titulo"
            className="font-display text-2xl leading-tight font-semibold md:text-3xl"
          >
            Contas a pagar
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDialog({ oneOff: false })}
            className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium hover:border-soft-lilac"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Conta fixa
          </button>
          <button
            type="button"
            onClick={() => setDialog({ oneOff: true })}
            className="flex min-h-11 items-center gap-2 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Gasto variável
          </button>
        </div>
      </header>

      <MonthNav month={month} current={monthOf(today)} onChange={setMonth} />

      {failed ? (
        <div className={card}>
          <p>Não deu para carregar suas contas agora.</p>
          <button
            type="button"
            onClick={() => {
              for (const q of queries) if (q.isError) void q.refetch()
            }}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 text-sm hover:border-soft-lilac"
          >
            Tentar de novo
          </button>
        </div>
      ) : loading ? (
        <p className="text-muted">Carregando…</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              ['Falta pagar', totals.open],
              ['Já pago', totals.paid],
              ['Total do mês', totals.total],
            ].map(([label, value]) => (
              <div key={label} className="rounded-card border border-line bg-surface p-4">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="mt-1 font-display text-lg font-semibold sm:text-xl">
                  {formatBRL(value as number)}
                </dd>
              </div>
            ))}
          </dl>

          {overdue.length > 0 && (
            <section aria-labelledby="atrasadas-titulo" className={card}>
              <h2 id="atrasadas-titulo" className="font-display text-base font-semibold">
                Em aberto de meses anteriores
              </h2>
              <BillList bills={overdue} today={today} onEdit={edit} />
            </section>
          )}

          <section aria-labelledby="vencimentos-titulo" className={card}>
            <h2 id="vencimentos-titulo" className="font-display text-base font-semibold">
              Vencem neste mês
            </h2>
            {due.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Nenhuma conta vence neste mês.</p>
            ) : (
              <BillList bills={due} today={today} onEdit={edit} />
            )}
          </section>

          {undated.length > 0 && (
            <Register id="sem-data" title="Gastos sem data" bills={undated} onEdit={edit} />
          )}

          <Register
            id="fixas"
            title="Contas fixas"
            bills={fixed}
            onEdit={edit}
            total={`${formatBRL(sumMoney(fixed.map((b) => b.amount)))} por mês`}
            empty="Cadastre as contas que se repetem todo mês, como mensalidade, celular ou aluguel."
          />
        </>
      )}

      {dialog && (
        <BillForm
          bill={dialog.bill}
          oneOff={dialog.oneOff}
          dueOn={all.find((b) => b.id === dialog.bill?.id)?.item?.date ?? null}
          paid={paid.some((p) => p.bill_id === dialog.bill?.id)}
          today={today}
          categories={financeCategories(transactions.data ?? [], all, budgets.data ?? []).expense}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  )
}

/** Cadastro de contas, sem olhar o mês. */
function Register({
  id,
  title,
  bills,
  total,
  empty,
  onEdit,
}: {
  id: string
  title: string
  bills: RecurringBillWithItem[]
  total?: string
  empty?: string
  onEdit: (bill: RecurringBill) => void
}) {
  return (
    <section aria-labelledby={`${id}-titulo`} className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`${id}-titulo`} className="font-display text-base font-semibold">
          {title}
        </h2>
        {total && bills.length > 0 && <p className="text-sm text-muted">{total}</p>}
      </div>
      {bills.length === 0 ? (
        <p className="mt-3 text-sm text-muted">{empty}</p>
      ) : (
        <ul className="mt-2">
          {bills.map((b) => (
            <li
              key={b.id}
              aria-label={b.name}
              className="flex items-center gap-3 border-b border-line-soft py-2 last:border-b-0"
            >
              <div className="min-w-0 flex-1">
                <p className="break-words">{b.name}</p>
                <p className="text-sm text-muted">
                  {[
                    b.due_day === null ? 'Sem vencimento' : `Todo dia ${b.due_day}`,
                    b.category ?? 'Sem categoria',
                    b.item?.archived_at ? 'arquivada na agenda' : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <p className="font-medium whitespace-nowrap">{formatBRL(b.amount)}</p>
              <button
                type="button"
                onClick={() => onEdit(b)}
                aria-label={`Editar cadastro de ${b.name}`}
                className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
              >
                <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
