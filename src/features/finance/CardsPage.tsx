import { ArrowLeft, FileUp, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { todayISO } from '../../lib/dates'
import type { CardPurchase, CreditCard } from '../../lib/db'
import { BillList } from './BillList'
import { CardImportDialog } from './CardImportDialog'
import { CardForm } from './CardForm'
import { CardPurchaseForm } from './CardPurchaseForm'
import {
  billsOfMonth,
  CARD_ENTRY_LABELS,
  type CardEntryKind,
  financeCategories,
  formatBRL,
  invoiceItems,
  invoiceTotal,
  monthLabel,
  monthOf,
  nextInvoiceDue,
  shortDate,
} from './finance'
import {
  useBillPayments,
  useBillPlans,
  useBills,
  useBudgets,
  useCardPurchases,
  useCards,
  useMonthParam,
  useMonthTransactions,
} from './hooks'
import { MonthNav } from './parts'

const cardBox = 'rounded-card border border-line bg-surface p-5'

type Dialog =
  | { kind: 'card'; card?: CreditCard }
  | { kind: 'import'; cardId: string }
  | { kind: 'purchase'; purchase?: CardPurchase; cardId?: string }

/** Cartões: a fatura do mês e as compras de cada um. */
export function CardsPage() {
  const [today] = useState(() => todayISO())
  const [month, setMonth] = useMonthParam(today)
  const cards = useCards()
  const purchases = useCardPurchases(month, today)
  const bills = useBills()
  const payments = useBillPayments()
  const plans = useBillPlans()
  // Só para sugerir as categorias já usadas.
  const transactions = useMonthTransactions(month)
  const budgets = useBudgets()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const close = () => setDialog(null)

  const queries = [cards, purchases, bills, payments, plans]
  const loading = queries.some((q) => q.isPending)
  const failed = queries.some((q) => q.isError)

  const allBills = bills.data ?? []
  const paid = payments.data ?? []
  const bought = purchases.data ?? []
  const billOf = (cardId: string) => allBills.find((b) => b.card_id === cardId)
  const list = (cards.data ?? []).map((c) => ({ ...c, dueDay: billOf(c.id)?.due_day ?? null }))
  const invoices = billsOfMonth(
    allBills.filter((b) => b.card_id),
    paid,
    month,
    today,
    plans.data ?? [],
    bought,
  )

  return (
    <section aria-labelledby="cartoes-pagina-titulo" className="flex flex-col gap-6">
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
            id="cartoes-pagina-titulo"
            className="font-display text-2xl leading-tight font-semibold md:text-3xl"
          >
            Cartões de crédito
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDialog({ kind: 'card' })}
            className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium hover:border-soft-lilac"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Cartão
          </button>
          {list.length > 0 && (
            <button
              type="button"
              onClick={() => setDialog({ kind: 'purchase' })}
              className="flex min-h-11 items-center gap-2 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine"
            >
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              Compra
            </button>
          )}
        </div>
      </header>

      <div>
        <MonthNav month={month} current={monthOf(today)} onChange={setMonth} />
        <p className="text-sm text-muted">Faturas que vencem neste mês.</p>
      </div>

      {failed ? (
        <div className={cardBox}>
          <p>Não deu para carregar seus cartões agora.</p>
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
      ) : list.length === 0 ? (
        <div className={`${cardBox} text-sm text-muted`}>
          <p>
            Cadastre um cartão com o dia em que a fatura fecha e o dia em que vence. As compras
            ficam aqui para acompanhar, e só o pagamento da fatura conta como saída.
          </p>
        </div>
      ) : (
        list.map((c) => {
          const items = invoiceItems(bought, c.id, month)
          const due = invoices.filter((b) => b.bill.card_id === c.id)
          return (
            <section key={c.id} aria-label={c.name} className={cardBox}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-base font-semibold break-words">{c.name}</h2>
                  <p className="text-sm text-muted">
                    Fecha dia {c.closing_day} ·{' '}
                    {c.dueDay ? `vence dia ${c.dueDay}` : 'sem vencimento na agenda'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDialog({ kind: 'card', card: c })}
                  aria-label={`Editar cartão ${c.name}`}
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
                >
                  <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
                </button>
              </div>
              <p className="mt-2">
                <span className="font-display text-xl font-semibold">
                  {formatBRL(invoiceTotal(bought, c.id, month))}
                </span>{' '}
                <span className="text-sm text-muted">em compras nesta fatura</span>
              </p>

              {due.length > 0 && <BillList bills={due} today={today} />}

              <h3 className="mt-4 text-sm font-medium">Compras</h3>
              {items.length === 0 ? (
                <p className="mt-2 text-sm text-muted">
                  Nenhuma compra na fatura de {monthLabel(month)}.
                </p>
              ) : (
                <ul>
                  {items.map(({ purchase: p, number, amount }) => {
                    const part =
                      p.kind !== 'compra'
                        ? CARD_ENTRY_LABELS[p.kind as CardEntryKind]
                        : p.installments > 1
                          ? `parcela ${number} de ${p.installments}`
                          : null
                    return (
                      <li key={p.id} className="border-b border-line-soft last:border-b-0">
                        <button
                          type="button"
                          onClick={() => setDialog({ kind: 'purchase', purchase: p })}
                          className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:bg-porcelain"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block break-words">
                              <span className="sr-only">Editar compra </span>
                              {p.description}
                            </span>
                            <span className="block text-sm text-muted">
                              {[
                                p.category ?? (p.kind === 'compra' ? 'Sem categoria' : null),
                                shortDate(p.purchased_on),
                                part,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </span>
                          <span className="font-medium whitespace-nowrap">{formatBRL(amount)}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setDialog({ kind: 'purchase', cardId: c.id })}
                  aria-label={`Registrar compra em ${c.name}`}
                  className="min-h-11 rounded-xl border border-line px-4 text-sm text-plum hover:border-soft-lilac"
                >
                  Registrar compra
                </button>
                <button
                  type="button"
                  onClick={() => setDialog({ kind: 'import', cardId: c.id })}
                  aria-label={`Importar fatura de ${c.name}`}
                  className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm text-plum hover:border-soft-lilac"
                >
                  <FileUp size={16} strokeWidth={1.8} aria-hidden="true" />
                  Importar fatura
                </button>
              </div>
            </section>
          )
        })
      )}

      {dialog?.kind === 'card' && (
        <CardForm
          card={dialog.card}
          dueDay={dialog.card ? (billOf(dialog.card.id)?.due_day ?? null) : null}
          nextDue={(day) => nextInvoiceDue(day, today, billOf(dialog.card!.id), paid, bought)}
          today={today}
          onClose={close}
        />
      )}
      {dialog?.kind === 'import' && (
        <CardImportDialog
          card={list.find((c) => c.id === dialog.cardId)!}
          today={today}
          onImported={setMonth}
          onClose={close}
        />
      )}
      {dialog?.kind === 'purchase' && (
        <CardPurchaseForm
          purchase={dialog.purchase}
          cardId={dialog.cardId}
          cards={list}
          today={today}
          categories={
            financeCategories(
              transactions.data ?? [],
              [...bought, ...allBills.filter((b) => !b.card_id)],
              budgets.data ?? [],
            ).expense
          }
          onClose={close}
        />
      )}
    </section>
  )
}
