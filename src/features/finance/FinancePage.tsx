import { ChevronLeft, ChevronRight, FileUp, PiggyBank, Pencil, Plus, Receipt } from 'lucide-react'
import { useMemo, useState } from 'react'
import { todayISO } from '../../lib/dates'
import type { Budget, FinancialGoal, RecurringBill, Transaction } from '../../lib/db'
import { useToast } from '../../ui/useToast'
import { BillForm } from './BillForm'
import { BudgetForm } from './BudgetForm'
import { ContributionForm } from './ContributionForm'
import {
  addMonths,
  BILL_STATUS_LABELS,
  type BillStatus,
  billMeta,
  billsOfMonth,
  type BudgetLevel,
  budgetMeta,
  type BudgetUsage,
  budgetUsage,
  categorySuggestions,
  formatBRL,
  fullDate,
  goalMeta,
  type GoalProgress,
  goalProgress,
  type MonthBill,
  monthLabel,
  monthOf,
  shortDate,
  summarizeMonth,
  transactionsOfMonth,
} from './finance'
import {
  useBills,
  useBudgets,
  useCreateTransaction,
  useDeleteTransaction,
  useGoalMovements,
  useGoals,
  useMonthTransactions,
} from './hooks'
import { GoalForm } from './GoalForm'
import { ImportDialog } from './ImportDialog'
import { WishlistSection } from './WishlistSection'
import { TransactionForm } from './TransactionForm'

const card = 'rounded-card border border-line bg-surface'
const actionButton =
  'flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium hover:border-soft-lilac'

const STATUS_STYLE: Record<BillStatus, string> = {
  paga: 'bg-sage text-deep-aubergine',
  atrasada: 'bg-rose-dust text-deep-aubergine',
  hoje: 'bg-butter text-deep-aubergine',
  'a-vencer': 'bg-lilac-wash text-plum',
}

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

type Dialog =
  | { kind: 'transaction'; transaction?: Transaction }
  | { kind: 'bill'; bill?: RecurringBill }
  | { kind: 'budget'; budget?: Budget }
  | { kind: 'goal'; goal?: FinancialGoal }
  | { kind: 'contribution'; progress: GoalProgress }
  | { kind: 'import' }

/** Financeiro: resumo do mês, contas fixas e lançamentos. */
export function FinancePage() {
  const [today] = useState(() => todayISO())
  const [month, setMonth] = useState(() => monthOf(today))
  const transactions = useMonthTransactions(month)
  const bills = useBills()
  const budgets = useBudgets()
  const goals = useGoals()
  const movements = useGoalMovements()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const close = () => setDialog(null)

  const list = useMemo(() => transactions.data ?? [], [transactions.data])
  const summary = summarizeMonth(list, month)
  const monthBills = billsOfMonth(bills.data ?? [], list, month, today)
  const monthTransactions = transactionsOfMonth(list, month)
  const usage = budgetUsage(budgets.data ?? [], list, month)
  const progress = goalProgress(goals.data ?? [], movements.data ?? [], today)
  const categories = categorySuggestions([
    ...list.map((t) => t.category),
    ...(bills.data ?? []).map((b) => b.category),
    ...(budgets.data ?? []).map((b) => b.category),
  ])
  const queries = [transactions, bills, budgets, goals, movements]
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

      <nav aria-label="Mês" className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setMonth((m) => addMonths(m, -1))}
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
          onClick={() => setMonth((m) => addMonths(m, 1))}
          aria-label="Próximo mês"
          className="flex size-11 items-center justify-center rounded-xl hover:bg-surface"
        >
          <ChevronRight size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
        {month !== monthOf(today) && (
          <button
            type="button"
            onClick={() => setMonth(monthOf(today))}
            className="min-h-11 rounded-xl px-3 text-sm text-plum hover:bg-surface"
          >
            Voltar para este mês
          </button>
        )}
      </nav>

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
          <dl className="grid gap-3 sm:grid-cols-3">
            <SummaryCard label="Entradas" value={summary.income} accent="bg-orchid" />
            <SummaryCard label="Saídas" value={summary.expense} accent="bg-rose-dust" />
            <SummaryCard label="Saldo do mês" value={summary.balance} accent="bg-sage" />
          </dl>

          <BillsSection
            bills={monthBills}
            hasAnyBill={(bills.data ?? []).length > 0}
            today={today}
            onEdit={(bill) => setDialog({ kind: 'bill', bill })}
            onNew={() => setDialog({ kind: 'bill' })}
          />

          <BudgetsSection
            usage={usage}
            onEdit={(budget) => setDialog({ kind: 'budget', budget })}
            onNew={() => setDialog({ kind: 'budget' })}
          />

          <GoalsSection
            progress={progress}
            onEdit={(goal) => setDialog({ kind: 'goal', goal })}
            onNew={() => setDialog({ kind: 'goal' })}
            onMove={(p) => setDialog({ kind: 'contribution', progress: p })}
          />

          <WishlistSection goals={progress} today={today} />

          <section aria-labelledby="lancamentos-titulo" className={`${card} p-5`}>
            <h2 id="lancamentos-titulo" className="font-display text-base font-semibold">
              Lançamentos
            </h2>
            {monthTransactions.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                Nada registrado neste mês. Comece pelo que entrou ou pelo último gasto.
              </p>
            ) : (
              <ul className="mt-2">
                {monthTransactions.map((t) => (
                  <li key={t.id} className="border-b border-line-soft last:border-b-0">
                    <button
                      type="button"
                      onClick={() => setDialog({ kind: 'transaction', transaction: t })}
                      aria-label={`${t.description}, ${t.kind === 'entrada' ? 'entrada' : 'saída'} de ${formatBRL(t.amount)} em ${shortDate(t.occurred_on)}`}
                      className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:bg-porcelain"
                    >
                      <span className="flex-1">
                        <span className="block">{t.description}</span>
                        <span className="block text-sm text-muted">
                          {[t.category, shortDate(t.occurred_on)].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span
                        className={
                          t.kind === 'entrada' ? 'font-medium text-orchid' : 'font-medium text-plum'
                        }
                      >
                        {t.kind === 'entrada' ? '+ ' : '− '}
                        {formatBRL(t.amount)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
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
          onClose={close}
        />
      )}
      {dialog?.kind === 'bill' && (
        <BillForm bill={dialog.bill} today={today} categories={categories} onClose={close} />
      )}
      {dialog?.kind === 'budget' && (
        <BudgetForm
          budget={dialog.budget}
          budgets={budgets.data ?? []}
          categories={categories}
          onClose={close}
        />
      )}
      {dialog?.kind === 'import' && <ImportDialog onClose={close} />}
      {dialog?.kind === 'goal' && (
        <GoalForm goal={dialog.goal} goals={goals.data ?? []} today={today} onClose={close} />
      )}
      {dialog?.kind === 'contribution' && (
        <ContributionForm
          goal={dialog.progress.goal}
          suggested={dialog.progress.suggestedMonthly}
          today={today}
          onClose={close}
        />
      )}
    </section>
  )
}

function SummaryCard({ label, value, accent }: { label: string; value: number; accent: string }) {
  return (
    <div className={`${card} flex flex-col gap-1 p-4`}>
      <dt className="flex items-center gap-2 text-sm text-muted">
        <span className={`size-2.5 rounded-full ${accent}`} aria-hidden="true" />
        {label}
      </dt>
      <dd className="font-display text-xl font-semibold">{formatBRL(value)}</dd>
    </div>
  )
}

function BillsSection({
  bills,
  hasAnyBill,
  today,
  onEdit,
  onNew,
}: {
  bills: MonthBill[]
  hasAnyBill: boolean
  today: string
  onEdit: (bill: RecurringBill) => void
  onNew: () => void
}) {
  const pay = useCreateTransaction()
  const unpay = useDeleteTransaction()
  const toast = useToast()
  const paidCount = bills.filter((b) => b.payment).length

  async function onPay(b: MonthBill) {
    try {
      await pay.mutateAsync({
        kind: 'saida',
        amount: b.bill.amount,
        description: b.bill.name,
        category: b.bill.category,
        occurred_on: today,
        bill_id: b.bill.id,
        bill_due_on: b.dueOn,
      })
      toast.show('Conta paga. Uma coisa a menos para lembrar.')
    } catch {
      toast.show('Não deu para marcar como paga agora. Tente de novo.')
    }
  }

  async function onUnpay(b: MonthBill) {
    if (!b.payment) return
    try {
      await unpay.mutateAsync(b.payment.id)
      toast.show('Pagamento desfeito.')
    } catch {
      toast.show('Não deu para desfazer agora. Tente de novo.')
    }
  }

  return (
    <section aria-labelledby="contas-titulo" className={`${card} p-5`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="contas-titulo" className="font-display text-base font-semibold">
          Contas do mês
        </h2>
        {bills.length > 0 && (
          <p className="text-sm text-muted" aria-live="polite">
            {paidCount} de {bills.length} {bills.length === 1 ? 'paga' : 'pagas'}
          </p>
        )}
      </div>

      {bills.length === 0 ? (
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
      ) : (
        <ul className="mt-2">
          {bills.map((b) => (
            <li
              key={`${b.bill.id}|${b.dueOn}`}
              className="flex flex-wrap items-center gap-3 border-b border-line-soft py-3 last:border-b-0"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate">{b.bill.name}</p>
                <p className="text-sm text-muted">{billMeta(b)}</p>
              </div>
              <p className="font-medium">{formatBRL(b.payment?.amount ?? b.bill.amount)}</p>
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
                  <button
                    type="button"
                    onClick={() => void onPay(b)}
                    disabled={pay.isPending}
                    aria-label={`Marcar ${b.bill.name} como paga`}
                    className="min-h-11 rounded-xl border border-line px-3 text-sm hover:border-soft-lilac disabled:opacity-60"
                  >
                    Marcar como paga
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onEdit(b.bill)}
                  aria-label={`Editar ${b.bill.name}`}
                  className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
                >
                  <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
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
                  <div className="min-w-0 flex-1">
                    <p className="truncate">{p.goal.name}</p>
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
