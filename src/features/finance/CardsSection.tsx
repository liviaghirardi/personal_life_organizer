import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import type { CardPurchase, CreditCard } from '../../lib/db'
import { formatBRL, invoiceTotal, type MonthKey } from './finance'

/** Quanto há na fatura de cada cartão neste mês. */
export function CardsSection({
  cards,
  purchases,
  month,
}: {
  cards: CreditCard[]
  purchases: CardPurchase[]
  month: MonthKey
}) {
  return (
    <section
      aria-labelledby="cartoes-titulo"
      className="rounded-card border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="cartoes-titulo" className="font-display text-base font-semibold">
          Cartões de crédito
        </h2>
        <Link
          to={`/financeiro/cartoes?mes=${month}`}
          className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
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
        <ul className="mt-1">
          {cards.map((c) => (
            <li
              key={c.id}
              className="flex min-h-11 items-center gap-3 border-b border-line-soft py-2 last:border-b-0"
            >
              <span className="min-w-0 flex-1 break-words">{c.name}</span>
              <span className="text-sm text-muted">fatura do mês</span>
              <span className="font-medium">{formatBRL(invoiceTotal(purchases, c.id, month))}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
