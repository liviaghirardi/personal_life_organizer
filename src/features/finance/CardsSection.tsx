import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import type { ISODate } from '../../lib/dates'
import type { CardPurchase, CreditCard, RecurringBillWithItem, Transaction } from '../../lib/db'
import { cardBox, LimitMeter } from './CardPanel'
import { cashbackTotals, invoiceDates, limitUsage, openInvoiceMonth } from './cardStats'
import { formatBRL, invoiceTotal, type MonthKey, monthName, monthOf, sumMoney } from './finance'

/** Cartões em destaque: neste mês, a fatura que está recebendo compras. */
export function CardsSection({
  cards,
  bills,
  payments,
  purchases,
  month,
  today,
}: {
  cards: CreditCard[]
  bills: RecurringBillWithItem[]
  payments: Transaction[]
  purchases: CardPurchase[]
  month: MonthKey
  today: ISODate
}) {
  const isCurrent = month === monthOf(today)
  const list = cards.map((c) => {
    const bill = bills.find((b) => b.card_id === c.id)
    return { ...c, bill, dueDay: bill?.due_day ?? null }
  })
  // O mesmo mês que a tela dos cartões abre.
  const invoice = isCurrent ? openInvoiceMonth(list, today) : month
  const totals = list.map((c) => invoiceTotal(purchases, c.id, invoice))
  const cashback = cashbackTotals(cards, purchases).balance

  return (
    <section aria-labelledby="cartoes-titulo" className={cardBox}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="cartoes-titulo" className="font-display text-base font-semibold">
          Cartões de crédito
        </h2>
        <Link
          to={isCurrent ? '/financeiro/cartoes' : `/financeiro/cartoes?mes=${month}`}
          className="-ml-3 flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain sm:ml-0"
        >
          {cards.length > 0 ? 'Ver faturas e compras' : 'Cadastrar cartão'}
          <ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" />
        </Link>
      </div>
      {cards.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          Acompanhe as compras do cartão sem que elas entrem nas saídas. Só o pagamento da fatura
          conta.
        </p>
      ) : (
        <>
          <p>
            <span className="font-display text-2xl font-semibold">
              {formatBRL(sumMoney(totals))}
            </span>{' '}
            <span className="text-sm text-muted">
              {cards.length > 1 ? 'nas faturas' : 'na fatura'} de {monthName(invoice)}
            </span>
          </p>
          <ul className="mt-2">
            {list.map((c, i) => {
              const usage = limitUsage(c, c.bill, payments, purchases, today)
              return (
                <li key={c.id} className="border-b border-line-soft py-3 last:border-b-0">
                  <div className="flex items-baseline gap-3">
                    <span className="min-w-0 flex-1 break-words">{c.name}</span>
                    <span className="font-medium whitespace-nowrap">{formatBRL(totals[i]!)}</span>
                  </div>
                  <p className="text-sm text-muted">{invoiceDates(c, invoice, today)}</p>
                  {usage && <LimitMeter usage={usage} name={c.name} />}
                </li>
              )
            })}
          </ul>
          {cashback > 0 && (
            <p className="mt-1 text-sm text-muted">{formatBRL(cashback)} de cashback acumulado</p>
          )}
        </>
      )}
    </section>
  )
}
