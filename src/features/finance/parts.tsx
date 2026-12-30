import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Transaction } from '../../lib/db'
import {
  addMonths,
  entryType,
  formatBRL,
  type MonthKey,
  monthLabel,
  type MonthSummary,
  shortDate,
} from './finance'

export function MonthNav({
  month,
  current,
  backLabel = 'Voltar para este mês',
  onChange,
}: {
  month: MonthKey
  /** O mês de hoje, para o atalho de voltar. */
  current: MonthKey
  backLabel?: string
  onChange: (month: MonthKey) => void
}) {
  return (
    <nav aria-label="Mês" className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => onChange(addMonths(month, -1))}
        aria-label="Mês anterior"
        className="flex size-11 items-center justify-center rounded-xl hover:bg-surface"
      >
        <ChevronLeft size={18} strokeWidth={1.8} aria-hidden="true" />
      </button>
      <p aria-live="polite" className="min-w-40 text-center font-medium first-letter:uppercase">
        {monthLabel(month)}
      </p>
      <button
        type="button"
        onClick={() => onChange(addMonths(month, 1))}
        aria-label="Próximo mês"
        className="flex size-11 items-center justify-center rounded-xl hover:bg-surface"
      >
        <ChevronRight size={18} strokeWidth={1.8} aria-hidden="true" />
      </button>
      {month !== current && (
        <button
          type="button"
          onClick={() => onChange(current)}
          className="min-h-11 rounded-xl px-3 text-sm text-plum hover:bg-surface"
        >
          {backLabel}
        </button>
      )}
    </nav>
  )
}

export function SummaryCards({ summary }: { summary: MonthSummary }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <SummaryCard label="Entradas" value={summary.income} accent="bg-orchid" />
      <SummaryCard label="Saídas" value={summary.expense} accent="bg-rose-dust" />
      <SummaryCard label="Reservas" value={summary.reserved} accent="bg-butter" />
      <SummaryCard label="Saldo do mês" value={summary.balance} accent="bg-sage" />
    </dl>
  )
}

function SummaryCard({ label, value, accent }: { label: string; value: number; accent: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-card border border-line bg-surface p-4">
      <dt className="flex items-center gap-2 text-sm text-muted">
        <span className={`size-2.5 rounded-full ${accent}`} aria-hidden="true" />
        {label}
      </dt>
      <dd className="font-display text-lg font-semibold sm:text-xl">{formatBRL(value)}</dd>
    </div>
  )
}

/** Lançamentos em lista; tocar em um abre a edição. */
export function TransactionList({
  transactions,
  places,
  onOpen,
}: {
  transactions: Transaction[]
  /** Nome de cada cofrinho e meta, pelo id. */
  places: Map<string, string>
  onOpen: (transaction: Transaction) => void
}) {
  return (
    <ul className="mt-2">
      {transactions.map((t) => (
        <li key={t.id} className="border-b border-line-soft last:border-b-0">
          <TransactionRow transaction={t} places={places} onOpen={() => onOpen(t)} />
        </li>
      ))}
    </ul>
  )
}

function TransactionRow({
  transaction: t,
  places,
  onOpen,
}: {
  transaction: Transaction
  places: Map<string, string>
  onOpen: () => void
}) {
  const type = entryType(t)
  const stored = t.kind === 'saida'
  const spoken =
    type === 'reserva'
      ? stored
        ? 'reserva guardada'
        : 'reserva retirada'
      : type === 'entrada'
        ? 'entrada'
        : 'saída'
  const place = places.get(t.pot_id ?? t.goal_id ?? '')
  const detail = type === 'reserva' ? (place ?? 'Reserva') : (t.category ?? 'Sem categoria')

  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:bg-porcelain"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate">{t.description}</span>
        <span className="block text-sm text-muted">
          {detail} · {shortDate(t.occurred_on)}
        </span>
      </span>
      {type === 'reserva' && (
        <span className="rounded-full bg-butter px-2.5 py-0.5 text-xs font-medium text-deep-aubergine">
          {stored ? 'Guardado' : 'Retirado'}
        </span>
      )}
      <span
        className={`font-medium whitespace-nowrap ${type === 'entrada' ? 'text-orchid-ink' : type === 'saida' ? 'text-plum' : ''}`}
      >
        <span className="sr-only">{spoken} de </span>
        <span aria-hidden="true">{type === 'entrada' ? '+ ' : type === 'saida' ? '− ' : ''}</span>
        {formatBRL(t.amount)}
      </span>
    </button>
  )
}
