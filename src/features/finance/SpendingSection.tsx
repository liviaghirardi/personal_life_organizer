import { ArrowRight, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { CreditCard } from '../../lib/db'
import { cardBox, MonthHistory, SpendingBars } from './CardPanel'
import type { Spending } from './cardStats'
import { addMonths, formatBRL, type MonthKey, monthLabel, monthName, shortDate } from './finance'
import {
  historyRange,
  monthSpending,
  sourcesText,
  spendingByCategory,
  spendingComparison,
  type SpendingData,
  type SpendingEntry,
  spendingHistory,
  spendingTotal,
} from './monthSpending'

/** Quantos gastos aparecem antes de "Ver todos". */
const RECENT = 8

/** Para onde foi o dinheiro: tocar num mês ou numa categoria filtra a tela. */
export function SpendingSection({
  data,
  cards,
  month,
  current,
  filter,
  onMonth,
  onFilter,
  onOpen,
}: {
  data: SpendingData
  cards: CreditCard[]
  month: MonthKey
  current: MonthKey
  filter: Spending | null
  onMonth: (month: MonthKey) => void
  onFilter: (category: Spending | null) => void
  onOpen: (entry: SpendingEntry) => void
}) {
  const [all, setAll] = useState(false)
  const entries = monthSpending(data, month)
  const listed = filter ? entries.filter((e) => e.key === filter.key) : entries
  const total = spendingTotal(listed)
  const previous = monthSpending(data, addMonths(month, -1))
  const comparison = spendingComparison(
    total,
    spendingTotal(filter ? previous.filter((e) => e.key === filter.key) : previous),
    month,
    current,
  )
  const details = [sourcesText(listed), comparison].filter(Boolean).join(' · ')
  const shown = all ? listed : listed.slice(0, RECENT)

  return (
    <section aria-labelledby="gastos-titulo" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id="gastos-titulo" className="font-display text-lg font-semibold break-words">
            Gastos de {monthName(month)}
            {filter && `: ${filter.label}`}
          </h2>
          <p aria-live="polite">
            <span className="font-display text-2xl font-semibold">{formatBRL(total)}</span>{' '}
            <span className="text-sm text-muted">{details}</span>
          </p>
        </div>
        {filter && (
          <button
            type="button"
            onClick={() => onFilter(null)}
            aria-label={`Tirar o filtro ${filter.label}`}
            className="flex min-h-11 items-center gap-1.5 rounded-xl bg-lilac-wash px-3 text-sm text-plum"
          >
            {filter.label}
            <X size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <SpendingBars
          title="Por categoria"
          rows={spendingByCategory(entries)}
          noun={['gasto', 'gastos']}
          empty={`Nenhum gasto em ${monthName(month)}.`}
          selected={filter?.key ?? null}
          onSelect={onFilter}
        />
        <MonthHistory
          title={`Mês a mês${filter ? `: ${filter.label}` : ''}`}
          points={spendingHistory(
            data,
            historyRange(month, current),
            month,
            current,
            filter?.key ?? null,
          )}
          selected={month}
          legend={['Mês escolhido', 'Meses até o atual', 'Parcelas que ainda vêm']}
          onSelect={onMonth}
        />
      </div>

      <section aria-labelledby="lista-gastos-titulo" className={cardBox}>
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <h3 id="lista-gastos-titulo" className="font-display text-base font-semibold">
            Últimos gastos
          </h3>
          <Link
            to={`/financeiro/lancamentos?mes=${month}`}
            className="-ml-3 flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain sm:ml-0"
          >
            Ver entradas e saídas
            <ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" />
          </Link>
        </div>
        <p className="text-sm text-muted">
          {listed.length === 0
            ? filter
              ? `Nada de ${filter.label} em ${monthLabel(month)}.`
              : 'Nada registrado neste mês. Comece pelo último gasto.'
            : 'No cartão conta a compra, parcela por parcela; pagar a fatura não conta de novo.'}
        </p>
        {listed.length > 0 && (
          <ul className="mt-2">
            {shown.map((e) => (
              <li key={e.id} className="border-b border-line-soft last:border-b-0">
                <EntryRow entry={e} cards={cards} onOpen={() => onOpen(e)} />
              </li>
            ))}
          </ul>
        )}
        {listed.length > RECENT && (
          <button
            type="button"
            onClick={() => setAll((v) => !v)}
            aria-expanded={all}
            className="mt-1 min-h-11 rounded-xl px-2 text-sm text-plum hover:bg-porcelain"
          >
            {all ? 'Ver só os últimos' : `Ver todos os gastos (${listed.length})`}
          </button>
        )}
      </section>
    </section>
  )
}

function EntryRow({
  entry: e,
  cards,
  onOpen,
}: {
  entry: SpendingEntry
  cards: CreditCard[]
  onOpen: () => void
}) {
  const detail = [e.category ?? 'Sem categoria', shortDate(e.date)]
  if (e.source === 'cartao') {
    const { purchase: p, number } = e
    if (p.installments > 1) detail.push(`parcela ${number} de ${p.installments}`)
    if (p.kind === 'estorno') detail.push('estorno')
    detail.push(cards.find((c) => c.id === p.card_id)?.name ?? 'Cartão')
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:bg-porcelain"
    >
      <span className="min-w-0 flex-1">
        <span className="block break-words">{e.description}</span>
        <span className="block text-sm text-muted">{detail.join(' · ')}</span>
      </span>
      <span className="font-medium whitespace-nowrap">
        <span className="sr-only">{e.source === 'cartao' ? 'no cartão, ' : 'saída de '}</span>
        {formatBRL(e.amount)}
      </span>
    </button>
  )
}
