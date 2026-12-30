import { ArrowLeft, FileUp, Pencil, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { todayISO } from '../../lib/dates'
import type { CardPurchase, CreditCard } from '../../lib/db'
import { BillList } from './BillList'
import { CardForm } from './CardForm'
import { CardImportDialog } from './CardImportDialog'
import type { ImportCard } from './cardImport'
import { cardBox, LimitMeter, MonthHistory, SpendingBars } from './CardPanel'
import {
  cashbackTotals,
  commitments,
  comparisonText,
  invoiceDates,
  invoiceHistory,
  itemsOf,
  limitUsage,
  matchesFilter,
  openInvoiceMonth,
  type SpendingBy,
  spendingBy,
  type SpendingFilter,
} from './cardStats'
import { CardPurchaseForm } from './CardPurchaseForm'
import {
  addMonths,
  billsOfMonth,
  CARD_ENTRY_LABELS,
  type CardEntryKind,
  financeCategories,
  formatBRL,
  type InvoiceItem,
  invoiceTotal,
  type MonthKey,
  monthLabel,
  monthName,
  nextInvoiceDue,
  shortDate,
  sumMoney,
} from './finance'
import {
  useBillPayments,
  useBillPlans,
  useBills,
  useBudgets,
  useCardHistory,
  useCards,
  useMonthParam,
  useMonthTransactions,
} from './hooks'
import { MonthNav } from './parts'

type Dialog =
  | { kind: 'card'; card?: CreditCard }
  | { kind: 'import'; cardId: string }
  | { kind: 'purchase'; purchase?: CardPurchase; cardId?: string }

/** Painel do cartão: a fatura, para onde foi o dinheiro e o que ainda vem. */
export function CardsPage() {
  const [today] = useState(() => todayISO())
  const [params, setParams] = useSearchParams()
  const cards = useCards()
  const purchases = useCardHistory()
  const bills = useBills()
  const payments = useBillPayments()
  const plans = useBillPlans()
  const budgets = useBudgets()
  const [filter, setFilter] = useState<SpendingFilter | null>(null)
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

  const asked = list.find((c) => c.id === params.get('cartao'))
  const shown = asked ? [asked] : list
  const ids = shown.map((c) => c.id)
  // Sem mês no endereço, abre a fatura que está recebendo compras.
  const open = openInvoiceMonth(shown, today)
  const [askedMonth] = useMonthParam(today)
  const month = params.has('mes') ? askedMonth : open
  // Só para sugerir as categorias já usadas.
  const transactions = useMonthTransactions(month)

  function go(changes: { mes?: MonthKey; cartao?: string | null }) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }
  const setMonth = (mes: MonthKey) => go({ mes })

  const items = itemsOf(bought, ids, month)
  const listed = items.filter((i) => matchesFilter(i.purchase, filter))
  const total = sumMoney(items.map((i) => i.amount))
  const previous = sumMoney(ids.map((id) => invoiceTotal(bought, id, addMonths(month, -1))))
  const ahead = commitments(bought, ids, open)
  const cashback = cashbackTotals(shown, bought)
  const invoices = billsOfMonth(
    allBills.filter((b) => b.card_id),
    paid,
    month,
    today,
    plans.data ?? [],
    bought,
  )
  const spending = (by: SpendingBy, title: string) => (
    <SpendingBars
      key={by}
      title={title}
      rows={spendingBy(items, by)}
      selected={filter?.by === by ? filter.key : null}
      onSelect={(row) => setFilter(row && { by, key: row.key, label: row.label })}
    />
  )

  return (
    <section aria-labelledby="cartoes-pagina-titulo" className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <Link
            to={params.has('mes') ? `/financeiro?mes=${month}` : '/financeiro'}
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
              onClick={() => setDialog({ kind: 'purchase', cardId: asked?.id })}
              className="flex min-h-11 items-center gap-2 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine"
            >
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              Compra
            </button>
          )}
        </div>
      </header>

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
        <>
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <MonthNav
                month={month}
                current={open}
                backLabel="Voltar para a fatura atual"
                onChange={setMonth}
              />
              <p className="text-sm text-muted">Faturas que vencem neste mês.</p>
            </div>
            {list.length > 1 && (
              <div role="group" aria-label="Cartão" className="flex flex-wrap gap-2">
                <Chip pressed={!asked} onClick={() => go({ cartao: null })}>
                  Todos
                </Chip>
                {list.map((c) => (
                  <Chip key={c.id} pressed={c === asked} onClick={() => go({ cartao: c.id })}>
                    {c.name}
                  </Chip>
                ))}
              </div>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-3 *:first:col-span-2 sm:grid-cols-3 sm:*:first:col-span-1">
            <Stat
              label={`${shown.length > 1 ? 'Faturas' : 'Fatura'} de ${monthName(month)}`}
              value={formatBRL(total)}
              detail={comparisonText(total, previous, month)}
            />
            <Stat
              label="Já assumido nas próximas"
              value={formatBRL(ahead.total)}
              detail={
                ahead.until
                  ? `Parcelas até ${monthLabel(ahead.until)}`
                  : `Nada depois da fatura de ${monthName(open)}`
              }
            />
            <Stat
              label="Cashback acumulado"
              value={formatBRL(cashback.balance)}
              detail={
                cashback.redeemed > 0
                  ? `${formatBRL(cashback.redeemed)} já abatidos em faturas`
                  : cashback.balance > 0
                    ? 'Ainda não resgatado'
                    : 'Informe em “Editar cartão”'
              }
            />
          </dl>

          <div className={shown.length > 1 ? 'grid items-start gap-6 lg:grid-cols-2' : undefined}>
            {shown.map((c) => {
              const due = invoices.filter((b) => b.bill.card_id === c.id)
              const usage = limitUsage(c, billOf(c.id), paid, bought, today)
              return (
                <section key={c.id} aria-label={c.name} className={cardBox}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-semibold break-words">{c.name}</h2>
                      <p className="text-sm text-muted">{invoiceDates(c, month, today)}</p>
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
                    <span className="text-sm text-muted">nesta fatura</span>
                  </p>
                  {usage && <LimitMeter usage={usage} name={c.name} />}
                  {due.length > 0 && <BillList bills={due} today={today} />}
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
            })}
          </div>

          <MonthHistory
            title={`Evolução das faturas${filter ? `: ${filter.label}` : ''}`}
            points={invoiceHistory(bought, ids, open, month, filter)}
            selected={month}
            legend={['Fatura escolhida', 'Faturas até a atual', 'Parcelas que ainda vêm']}
            onSelect={setMonth}
          />

          <div className="grid items-start gap-6 lg:grid-cols-2">
            {spending('category', 'Por categoria')}
            {spending('place', 'Por lugar')}
          </div>

          <section aria-labelledby="compras-titulo" className={cardBox}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="compras-titulo" className="font-display text-base font-semibold">
                Compras
              </h2>
              {filter && (
                <button
                  type="button"
                  onClick={() => setFilter(null)}
                  aria-label={`Tirar o filtro ${filter.label}`}
                  className="flex min-h-11 items-center gap-1.5 rounded-xl bg-lilac-wash px-3 text-sm text-plum"
                >
                  {filter.label}
                  <X size={14} strokeWidth={2} aria-hidden="true" />
                </button>
              )}
            </div>
            <p aria-live="polite" className="text-sm text-muted">
              {listed.length === 0
                ? filter
                  ? `Nada de ${filter.label} na fatura de ${monthLabel(month)}.`
                  : `Nenhuma compra na fatura de ${monthLabel(month)}.`
                : `${listed.length} ${listed.length === 1 ? 'item' : 'itens'} · ${formatBRL(sumMoney(listed.map((i) => i.amount)))}`}
            </p>
            {listed.length > 0 && (
              <ul className="mt-1">
                {listed.map((item) => (
                  <li key={item.purchase.id} className="border-b border-line-soft last:border-b-0">
                    <PurchaseRow
                      item={item}
                      card={shown.length > 1 ? cardOf(list, item) : undefined}
                      onOpen={() => setDialog({ kind: 'purchase', purchase: item.purchase })}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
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

const cardOf = (cards: ImportCard[], { purchase }: InvoiceItem) =>
  cards.find((c) => c.id === purchase.card_id)?.name

function Chip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`min-h-11 rounded-xl border px-4 text-sm ${
        pressed
          ? 'border-soft-lilac bg-lavender-mist font-medium text-plum'
          : 'border-line bg-surface hover:border-soft-lilac'
      }`}
    >
      {children}
    </button>
  )
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string | null }) {
  return (
    <div className="flex flex-col gap-1 rounded-card border border-line bg-surface p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd>
        <span className="block font-display text-xl font-semibold">{value}</span>
        {detail && <span className="mt-0.5 block text-sm text-muted">{detail}</span>}
      </dd>
    </div>
  )
}

function PurchaseRow({
  item: { purchase: p, number, amount },
  card,
  onOpen,
}: {
  item: InvoiceItem
  card?: string
  onOpen: () => void
}) {
  const part =
    p.kind !== 'compra'
      ? CARD_ENTRY_LABELS[p.kind as CardEntryKind]
      : p.installments > 1
        ? `parcela ${number} de ${p.installments}`
        : null
  return (
    <button
      type="button"
      onClick={onOpen}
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
            card,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
      <span className="font-medium whitespace-nowrap">{formatBRL(amount)}</span>
    </button>
  )
}
