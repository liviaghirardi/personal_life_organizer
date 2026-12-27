import { ArrowLeft, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { todayISO } from '../../lib/dates'
import type { Transaction } from '../../lib/db'
import { Field, field } from '../studies/Field'
import {
  categoryKey,
  categoryTotals,
  type CategoryTotal,
  entryType,
  type EntryType,
  financeCategories,
  formatBRL,
  monthOf,
  placeNames,
  summarizeMonth,
  transactionsOfMonth,
} from './finance'
import {
  useAccounts,
  useBills,
  useBudgets,
  useGoals,
  useMonthParam,
  useMonthTransactions,
  usePots,
} from './hooks'
import { MonthNav, SummaryCards, TransactionList } from './parts'
import { TransactionForm } from './TransactionForm'

const card = 'rounded-card border border-line bg-surface p-5'

const FILTERS: { value: EntryType | 'todos'; label: string }[] = [
  { value: 'todos', label: 'Tudo' },
  { value: 'entrada', label: 'Entradas' },
  { value: 'saida', label: 'Saídas' },
  { value: 'reserva', label: 'Reservas' },
]

const NEW_LABEL: Record<EntryType, string> = {
  entrada: 'Nova entrada',
  saida: 'Nova saída',
  reserva: 'Nova reserva',
}

/** Categoria escolhida no filtro; '' é "sem categoria". */
const keyOf = (category: string | null) => (category ? categoryKey(category) : '')

/** Entradas e saídas do mês: ver, filtrar, editar e categorizar. */
export function MovementsPage() {
  const [today] = useState(() => todayISO())
  const [month, setMonth] = useMonthParam(today)
  const transactions = useMonthTransactions(month)
  const bills = useBills()
  const budgets = useBudgets()
  const goals = useGoals()
  const pots = usePots()
  const accounts = useAccounts()
  const [params] = useSearchParams()
  /** '' = todas; 'sem' = lançamentos sem conta. */
  const [account, setAccount] = useState(() => params.get('conta') ?? '')
  const [type, setType] = useState<EntryType | 'todos'>('todos')
  const [category, setCategory] = useState<string | null>(null)
  const [dialog, setDialog] = useState<{ transaction?: Transaction } | null>(null)

  const queries = [transactions, bills, budgets, goals, pots, accounts]
  const loading = queries.some((q) => q.isPending)
  const failed = queries.some((q) => q.isError)

  const list = transactionsOfMonth(transactions.data ?? [], month).filter(
    (t) => account === '' || (t.account_id ?? 'sem') === account,
  )
  const shown = list.filter(
    (t) =>
      (type === 'todos' || entryType(t) === type) &&
      (category === null || keyOf(t.category) === category),
  )
  const totalsOf = (wanted: EntryType) =>
    categoryTotals(list.filter((t) => entryType(t) === wanted))
  const newType = type === 'todos' ? 'saida' : type

  function filterBy(nextType: EntryType | 'todos', nextCategory: string | null = null) {
    setType(nextType)
    setCategory(nextCategory)
  }
  const breakdown = (wanted: 'entrada' | 'saida', title: string) =>
    (type === 'todos' || type === wanted) && (
      <CategoryCard
        title={title}
        totals={totalsOf(wanted)}
        selected={type === wanted ? category : null}
        onSelect={(key) =>
          type === wanted && category === key ? filterBy(wanted) : filterBy(wanted, key)
        }
      />
    )

  return (
    <section aria-labelledby="movimentos-titulo" className="flex flex-col gap-6">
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
            id="movimentos-titulo"
            className="font-display text-2xl leading-tight font-semibold md:text-3xl"
          >
            Entradas e saídas
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setDialog({})}
          className="flex min-h-11 items-center gap-2 self-start rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine md:self-auto"
        >
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          {type === 'todos' ? 'Lançamento' : NEW_LABEL[type]}
        </button>
      </header>

      <MonthNav month={month} current={monthOf(today)} onChange={setMonth} />

      {failed ? (
        <div className={card}>
          <p>Não deu para carregar seus lançamentos agora.</p>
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
          {(accounts.data ?? []).length > 0 && (
            <div className="max-w-xs">
              <Field id="filtro-conta" label="Conta">
                <select
                  id="filtro-conta"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  className={field}
                >
                  <option value="">Todas</option>
                  {(accounts.data ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                  <option value="sem">Sem conta</option>
                </select>
              </Field>
            </div>
          )}

          <SummaryCards summary={summarizeMonth(list, month)} />

          <div role="group" aria-label="Mostrar" className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={type === f.value}
                onClick={() => filterBy(f.value)}
                className="min-h-11 rounded-xl border border-line bg-surface px-4 text-sm hover:border-soft-lilac aria-pressed:border-plum aria-pressed:bg-lilac-wash aria-pressed:font-semibold"
              >
                {f.label}
              </button>
            ))}
          </div>

          {type !== 'reserva' && (
            <div className={`grid items-start gap-6 ${type === 'todos' ? 'md:grid-cols-2' : ''}`}>
              {breakdown('entrada', 'Entradas por categoria')}
              {breakdown('saida', 'Saídas por categoria')}
            </div>
          )}

          <section aria-labelledby="lista-titulo" className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="lista-titulo" className="font-display text-base font-semibold">
                Lançamentos
              </h2>
              {category !== null && (
                <button
                  type="button"
                  onClick={() => filterBy(type)}
                  className="min-h-11 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
                >
                  Ver todas as categorias
                </button>
              )}
            </div>
            {shown.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                {list.length === 0
                  ? account === ''
                    ? 'Nada registrado neste mês.'
                    : 'Nada nesta conta neste mês.'
                  : 'Nenhum lançamento com esse filtro neste mês.'}
              </p>
            ) : (
              <TransactionList
                transactions={shown}
                places={placeNames(pots.data ?? [], goals.data ?? [])}
                onOpen={(transaction) => setDialog({ transaction })}
              />
            )}
          </section>
        </>
      )}

      {dialog && (
        <TransactionForm
          transaction={dialog.transaction}
          initialType={newType}
          today={today}
          categories={financeCategories(list, bills.data ?? [], budgets.data ?? [])}
          goals={goals.data ?? []}
          pots={pots.data ?? []}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  )
}

function CategoryCard({
  title,
  totals,
  selected,
  onSelect,
}: {
  title: string
  totals: CategoryTotal[]
  selected: string | null
  onSelect: (key: string) => void
}) {
  return (
    <section aria-label={title} className={card}>
      <h2 className="font-display text-base font-semibold">{title}</h2>
      {totals.length === 0 ? (
        <p className="mt-3 text-sm text-muted">Nada neste mês.</p>
      ) : (
        <ul className="mt-2">
          {totals.map((t) => {
            const key = keyOf(t.category)
            return (
              <li key={key} className="border-b border-line-soft last:border-b-0">
                <button
                  type="button"
                  aria-pressed={selected === key}
                  onClick={() => onSelect(key)}
                  className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm hover:bg-porcelain aria-pressed:bg-lilac-wash aria-pressed:font-semibold"
                >
                  <span className="min-w-0 flex-1 truncate">
                    {t.category ?? 'Sem categoria'}
                    <span className="text-muted"> · {t.count}</span>
                  </span>
                  <span className="font-medium">{formatBRL(t.total)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
