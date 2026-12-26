import { ArrowRight, FileUp, PiggyBank, Pencil, Plus, Receipt } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { todayISO } from '../../lib/dates'
import type { Budget, FinancialGoal, RecurringBill, SavingsPot, Transaction } from '../../lib/db'
import { AccountsSection } from './AccountsSection'
import { BillForm } from './BillForm'
import { BillList } from './BillList'
import { BudgetForm } from './BudgetForm'
import { ContributionForm, type ReserveTarget } from './ContributionForm'
import {
  billsOfMonth,
  type BudgetLevel,
  budgetMeta,
  type BudgetUsage,
  budgetUsage,
  financeCategories,
  formatBRL,
  fullDate,
  goalMeta,
  type GoalProgress,
  goalProgress,
  type DueBill,
  overdueBills,
  monthOf,
  placeNames,
  potBalances,
  summarizeMonth,
  transactionsOfMonth,
} from './finance'
import {
  useAccountBalances,
  useAccounts,
  useBillPayments,
  useBillPlans,
  useBills,
  useBudgets,
  useCardPurchases,
  useCards,
  useGoals,
  useMonthParam,
  useMonthTransactions,
  usePots,
  useReserveMovements,
} from './hooks'
import { CardsSection } from './CardsSection'
import { GoalForm } from './GoalForm'
import { ImportDialog } from './ImportDialog'
import { MonthNav, SummaryCards, TransactionList } from './parts'
import { PotForm } from './PotForm'
import { PotsSection } from './PotsSection'
import { WishlistSection } from './WishlistSection'
import { TransactionForm } from './TransactionForm'

const card = 'rounded-card border border-line bg-surface'
const actionButton =
  'flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium hover:border-soft-lilac'

/** Barra: a cor muda perto do limite e acima dele; o texto ao lado diz o mesmo. */
const BUDGET_BAR: Record<BudgetLevel, string> = {
  ok: 'bg-orchid',
  perto: 'bg-warning',
  acima: 'bg-danger',
}

const BUDGET_PILL: Record<Exclude<BudgetLevel, 'ok'>, { label: string; style: string }> = {
  perto: { label: 'Perto do limite', style: 'bg-butter text-deep-aubergine' },
  acima: { label: 'Acima do limite', style: 'bg-rose-dust text-deep-aubergine' },
}

/** Quantos lançamentos aparecem aqui; a lista inteira tem página própria. */
const RECENT = 8

type Dialog =
  | { kind: 'transaction'; transaction?: Transaction }
  | { kind: 'bill'; bill?: RecurringBill }
  | { kind: 'budget'; budget?: Budget }
  | { kind: 'goal'; goal?: FinancialGoal }
  | { kind: 'pot'; pot?: SavingsPot }
  | { kind: 'move'; target: ReserveTarget }
  | { kind: 'import' }

/** Financeiro: resumo do mês, contas, orçamento, cofrinhos, metas e últimos lançamentos. */
export function FinancePage() {
  const [today] = useState(() => todayISO())
  const [month, setMonth] = useMonthParam(today)
  const transactions = useMonthTransactions(month)
  const bills = useBills()
  const payments = useBillPayments()
  const plans = useBillPlans()
  const accounts = useAccounts()
  const balances = useAccountBalances(today)
  const cards = useCards()
  const purchases = useCardPurchases(month, today)
  const budgets = useBudgets()
  const goals = useGoals()
  const pots = usePots()
  const movements = useReserveMovements()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const close = () => setDialog(null)

  const list = useMemo(() => transactions.data ?? [], [transactions.data])
  const summary = summarizeMonth(list, month)
  const paid = payments.data ?? []
  const bought = purchases.data ?? []
  const invoiceBillIds = new Set((bills.data ?? []).filter((b) => b.card_id).map((b) => b.id))
  const monthBills = billsOfMonth(bills.data ?? [], paid, month, today, plans.data ?? [], bought)
  const overdue =
    month === monthOf(today)
      ? overdueBills(bills.data ?? [], paid, today, plans.data ?? [], bought)
      : []
  const monthTransactions = transactionsOfMonth(list, month)
  const usage = budgetUsage(budgets.data ?? [], list, month, bought, invoiceBillIds)
  const progress = goalProgress(goals.data ?? [], movements.data ?? [], today)
  const potList = potBalances(pots.data ?? [], movements.data ?? [])
  const categories = financeCategories(list, bills.data ?? [], budgets.data ?? [])
  const queries = [
    transactions,
    bills,
    payments,
    plans,
    accounts,
    balances,
    cards,
    purchases,
    budgets,
    goals,
    pots,
    movements,
  ]
  const loading = queries.some((q) => q.isPending)
  const failed = queries.some((q) => q.isError)

  return (
    <section aria-labelledby="financeiro-titulo" className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm text-muted">Financeiro</p>
          <h1
            id="financeiro-titulo"
            className="mt-1 font-display text-2xl leading-tight font-semibold md:text-3xl"
          >
            Seu dinheiro, sem sustos
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDialog({ kind: 'import' })}
            className={actionButton}
          >
            <FileUp size={16} strokeWidth={1.8} aria-hidden="true" />
            Importar CSV
          </button>
          <button
            type="button"
            onClick={() => setDialog({ kind: 'bill' })}
            className={actionButton}
          >
            <Receipt size={16} strokeWidth={1.8} aria-hidden="true" />
            Conta fixa
          </button>
          <button
            type="button"
            onClick={() => setDialog({ kind: 'transaction' })}
            className="flex min-h-11 items-center gap-2 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Lançamento
          </button>
        </div>
      </header>

      <MonthNav month={month} current={monthOf(today)} onChange={setMonth} />

      {failed ? (
        <div className={`${card} p-5`}>
          <p>Não deu para carregar suas finanças agora.</p>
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
          <SummaryCards summary={summary} />

          <AccountsSection
            accounts={accounts.data ?? []}
            balances={balances.data ?? []}
            month={month}
          />

          <BillsSection
            bills={monthBills}
            overdue={overdue}
            month={month}
            hasAnyBill={(bills.data ?? []).length > 0}
            today={today}
            onEdit={(bill) => setDialog({ kind: 'bill', bill })}
            onNew={() => setDialog({ kind: 'bill' })}
          />

          <CardsSection cards={cards.data ?? []} purchases={bought} month={month} />

          <BudgetsSection
            usage={usage}
            onEdit={(budget) => setDialog({ kind: 'budget', budget })}
            onNew={() => setDialog({ kind: 'budget' })}
          />

          <PotsSection
            balances={potList}
            onNew={() => setDialog({ kind: 'pot' })}
            onEdit={(pot) => setDialog({ kind: 'pot', pot })}
            onMove={(pot) => setDialog({ kind: 'move', target: { kind: 'pot', pot } })}
          />

          <GoalsSection
            progress={progress}
            onEdit={(goal) => setDialog({ kind: 'goal', goal })}
            onNew={() => setDialog({ kind: 'goal' })}
            onMove={(p) =>
              setDialog({
                kind: 'move',
                target: { kind: 'goal', goal: p.goal, suggested: p.suggestedMonthly },
              })
            }
          />

          <WishlistSection goals={progress} today={today} />

          <section aria-labelledby="lancamentos-titulo" className={`${card} p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="lancamentos-titulo" className="font-display text-base font-semibold">
                Últimos lançamentos
              </h2>
              <Link
                to={`/financeiro/lancamentos?mes=${month}`}
                className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
              >
                Ver entradas e saídas
                <ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" />
              </Link>
            </div>
            {monthTransactions.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                Nada registrado neste mês. Comece pelo que entrou ou pelo último gasto.
              </p>
            ) : (
              <TransactionList
                transactions={monthTransactions.slice(0, RECENT)}
                places={placeNames(pots.data ?? [], goals.data ?? [])}
                onOpen={(transaction) => setDialog({ kind: 'transaction', transaction })}
              />
            )}
          </section>
        </>
      )}

      {dialog?.kind === 'transaction' && (
        <TransactionForm
          transaction={dialog.transaction}
          today={today}
          categories={categories}
          goals={goals.data ?? []}
          pots={pots.data ?? []}
          onClose={close}
        />
      )}
      {dialog?.kind === 'bill' && (
        <BillForm
          bill={dialog.bill}
          oneOff={dialog.bill?.due_day === null}
          dueOn={bills.data?.find((b) => b.id === dialog.bill?.id)?.item?.date ?? null}
          paid={paid.some((p) => p.bill_id === dialog.bill?.id)}
          today={today}
          categories={categories.expense}
          onClose={close}
        />
      )}
      {dialog?.kind === 'budget' && (
        <BudgetForm
          budget={dialog.budget}
          budgets={budgets.data ?? []}
          categories={categories.expense}
          onClose={close}
        />
      )}
      {dialog?.kind === 'import' && <ImportDialog onClose={close} />}
      {dialog?.kind === 'goal' && (
        <GoalForm goal={dialog.goal} goals={goals.data ?? []} today={today} onClose={close} />
      )}
      {dialog?.kind === 'pot' && (
        <PotForm pot={dialog.pot} pots={pots.data ?? []} onClose={close} />
      )}
      {dialog?.kind === 'move' && (
        <ContributionForm target={dialog.target} today={today} onClose={close} />
      )}
    </section>
  )
}

function BillsSection({
  bills,
  overdue,
  hasAnyBill,
  month,
  today,
  onEdit,
  onNew,
}: {
  bills: DueBill[]
  overdue: DueBill[]
  hasAnyBill: boolean
  month: string
  today: string
  onEdit: (bill: RecurringBill) => void
  onNew: () => void
}) {
  const paidCount = bills.filter((b) => b.payment).length

  return (
    <section aria-labelledby="contas-titulo" className={`${card} p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="contas-titulo" className="font-display text-base font-semibold">
          Contas do mês
        </h2>
        <Link
          to={`/financeiro/contas?mes=${month}`}
          className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
        >
          Ver contas a pagar
          <ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" />
        </Link>
      </div>
      {bills.length > 0 && (
        <p className="text-sm text-muted" aria-live="polite">
          {paidCount} de {bills.length} {bills.length === 1 ? 'paga' : 'pagas'}
        </p>
      )}
      {overdue.length > 0 && (
        <p className="mt-2 text-sm">
          {overdue.length === 1
            ? '1 conta de meses anteriores ainda está em aberto.'
            : `${overdue.length} contas de meses anteriores ainda estão em aberto.`}
        </p>
      )}

      {bills.length > 0 ? (
        <BillList bills={bills} today={today} onEdit={onEdit} />
      ) : (
        <div className="mt-3 text-sm text-muted">
          {hasAnyBill ? (
            <p>Nenhuma conta vence neste mês.</p>
          ) : (
            <>
              <p>
                Cadastre as contas que se repetem, como mensalidade, celular ou aluguel. O LUNÉ
                coloca cada uma na agenda e lembra antes de vencer.
              </p>
              <button
                type="button"
                onClick={onNew}
                className="mt-3 min-h-11 rounded-xl border border-line px-4 text-plum hover:border-soft-lilac"
              >
                Cadastrar conta fixa
              </button>
            </>
          )}
        </div>
      )}
    </section>
  )
}

function BudgetsSection({
  usage,
  onEdit,
  onNew,
}: {
  usage: BudgetUsage[]
  onEdit: (budget: Budget) => void
  onNew: () => void
}) {
  return (
    <section aria-labelledby="orcamento-titulo" className={`${card} p-5`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="orcamento-titulo" className="font-display text-base font-semibold">
          Orçamento do mês
        </h2>
        {usage.length > 0 && (
          <button
            type="button"
            onClick={onNew}
            className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Novo orçamento
          </button>
        )}
      </div>

      {usage.length === 0 ? (
        <div className="mt-3 text-sm text-muted">
          <p>
            Defina quanto quer gastar por mês em cada categoria, como alimentação ou lazer. O LUNÉ
            mostra quanto já foi e avisa quando estiver perto do limite.
          </p>
          <button
            type="button"
            onClick={onNew}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 text-plum hover:border-soft-lilac"
          >
            Criar orçamento
          </button>
        </div>
      ) : (
        <ul className="mt-2">
          {usage.map((u) => {
            const pill = u.level === 'ok' ? null : BUDGET_PILL[u.level]
            const percent = Math.round(u.ratio * 100)
            return (
              <li
                key={u.budget.id}
                aria-label={u.budget.category}
                className="border-b border-line-soft py-3 last:border-b-0"
              >
                <div className="flex items-center gap-3">
                  <p className="min-w-0 flex-1 truncate">{u.budget.category}</p>
                  <p className="text-sm">
                    <span className="font-medium">{formatBRL(u.spent)}</span>
                    <span className="text-muted"> de {formatBRL(u.budget.monthly_limit)}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => onEdit(u.budget)}
                    aria-label={`Editar orçamento de ${u.budget.category}`}
                    className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
                  >
                    <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
                  </button>
                </div>
                <div
                  className="mt-1 h-2 overflow-hidden rounded-full bg-lavender-mist"
                  aria-hidden="true"
                >
                  <div
                    data-level={u.level}
                    className={`h-full rounded-full ${BUDGET_BAR[u.level]}`}
                    style={{ width: `${Math.min(percent, 100)}%` }}
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <p className="text-muted">
                    {budgetMeta(u)} · {percent}%
                  </p>
                  {pill && (
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${pill.style}`}
                    >
                      {pill.label}
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function GoalsSection({
  progress,
  onEdit,
  onNew,
  onMove,
}: {
  progress: GoalProgress[]
  onEdit: (goal: FinancialGoal) => void
  onNew: () => void
  onMove: (progress: GoalProgress) => void
}) {
  return (
    <section aria-labelledby="metas-titulo" className={`${card} p-5`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="metas-titulo" className="font-display text-base font-semibold">
          Metas de investimento
        </h2>
        {progress.length > 0 && (
          <button
            type="button"
            onClick={onNew}
            className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Nova meta
          </button>
        )}
      </div>

      {progress.length === 0 ? (
        <div className="mt-3 text-sm text-muted">
          <p>
            Junte para a reserva, uma viagem ou um curso. Diga quanto e até quando, e o LUNÉ mostra
            quanto guardar por mês.
          </p>
          <button
            type="button"
            onClick={onNew}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 text-plum hover:border-soft-lilac"
          >
            Criar meta
          </button>
        </div>
      ) : (
        <ul className="mt-2">
          {progress.map((p) => {
            const percent = Math.floor(p.ratio * 100)
            return (
              <li
                key={p.goal.id}
                aria-label={p.goal.name}
                className="border-b border-line-soft py-3 last:border-b-0"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-40 flex-1">
                    <p className="break-words">{p.goal.name}</p>
                    {p.goal.target_date && (
                      <p className="text-sm text-muted">até {fullDate(p.goal.target_date)}</p>
                    )}
                  </div>
                  <p className="text-sm">
                    <span className="font-medium">{formatBRL(p.saved)}</span>
                    <span className="text-muted"> de {formatBRL(p.goal.target_amount)}</span>
                  </p>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => onMove(p)}
                      aria-label={`Registrar aporte em ${p.goal.name}`}
                      className="flex min-h-11 items-center gap-1.5 rounded-xl border border-line px-3 text-sm hover:border-soft-lilac"
                    >
                      <PiggyBank size={16} strokeWidth={1.6} aria-hidden="true" />
                      Aporte
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(p.goal)}
                      aria-label={`Editar meta ${p.goal.name}`}
                      className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
                    >
                      <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div
                  className="mt-1 h-2 overflow-hidden rounded-full bg-lavender-mist"
                  aria-hidden="true"
                >
                  <div
                    className={`h-full rounded-full ${p.reached ? 'bg-success' : 'bg-orchid'}`}
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <p className="text-muted">
                    {goalMeta(p)} · {percent}%
                  </p>
                  {p.reached && (
                    <span className="inline-flex items-center rounded-full bg-sage px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-deep-aubergine">
                      Alcançada
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
