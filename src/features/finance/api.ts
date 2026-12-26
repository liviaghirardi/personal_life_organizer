import type {
  NewWishlistItem,
  WishlistItem,
  WishlistItemChanges,
  Budget,
  BudgetChanges,
  FinancialGoal,
  FinancialGoalChanges,
  NewBudget,
  NewFinancialGoal,
  NewTransaction,
  RecurringBill,
  RecurringBillWithItem,
  Transaction,
  TransactionChanges,
} from '../../lib/db'
import type { ISODate } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import type { GoalMovement } from './finance'

/**
 * Lançamentos com data no período e pagamentos de contas que vencem nele
 * (uma conta de dezembro paga em novembro ainda aparece como paga em dezembro).
 */
export async function fetchTransactions(from: ISODate, to: ISODate): Promise<Transaction[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select('*')
    .or(
      `and(occurred_on.gte.${from},occurred_on.lte.${to}),and(bill_due_on.gte.${from},bill_due_on.lte.${to})`,
    )
    .order('occurred_on', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function createTransaction(values: NewTransaction): Promise<Transaction> {
  const { data, error } = await supabase.from('transactions').insert(values).select().single()
  if (error) throw error
  return data
}

/** Vários lançamentos de uma vez (importação): ou entram todos, ou nenhum. */
export async function createTransactions(values: NewTransaction[]): Promise<number> {
  const { error, count } = await supabase.from('transactions').insert(values, { count: 'exact' })
  if (error) throw error
  return count ?? values.length
}

export async function updateTransaction(id: string, changes: TransactionChanges): Promise<void> {
  const { error } = await supabase.from('transactions').update(changes).eq('id', id)
  if (error) throw error
}

export async function deleteTransaction(id: string): Promise<void> {
  const { error } = await supabase.from('transactions').delete().eq('id', id)
  if (error) throw error
}

export async function fetchBills(): Promise<RecurringBillWithItem[]> {
  const { data, error } = await supabase
    .from('recurring_bills')
    .select('*, item:items(id, date, rrule, archived_at)')
    .order('due_day')
    .order('name')
  if (error) throw error
  return data as RecurringBillWithItem[]
}

export type BillInput = {
  name: string
  amount: number
  dueDay: number
  category: string | null
}

/** Cria a conta e o item mensal na agenda. */
export async function createBill(
  input: BillInput & { firstDue: ISODate; remindDays: number },
): Promise<RecurringBill> {
  const { data, error } = await supabase.rpc('create_recurring_bill', {
    p_name: input.name,
    p_amount: input.amount,
    p_due_day: input.dueDay,
    p_first_due: input.firstDue,
    p_category: input.category ?? undefined,
    p_remind_days: input.remindDays,
  })
  if (error) throw error
  return data
}

/** Altera a conta e o item; mudar o dia recomeça a repetição em nextDue. */
export async function updateBill(
  id: string,
  input: BillInput & { nextDue?: ISODate },
): Promise<RecurringBill> {
  const { data, error } = await supabase.rpc('update_recurring_bill', {
    p_id: id,
    p_name: input.name,
    p_amount: input.amount,
    p_due_day: input.dueDay,
    p_category: input.category ?? undefined,
    p_next_due: input.nextDue,
  })
  if (error) throw error
  return data
}

/** Exclui a conta e o item da agenda; os pagamentos ficam como saídas. */
export async function deleteBill(id: string): Promise<void> {
  const { error } = await supabase.from('recurring_bills').delete().eq('id', id)
  if (error) throw error
}

export async function fetchBudgets(): Promise<Budget[]> {
  const { data, error } = await supabase
    .from('budgets')
    .select('*')
    .order('position')
    .order('category')
  if (error) throw error
  return data
}

export async function createBudget(values: NewBudget): Promise<Budget> {
  const { data, error } = await supabase.from('budgets').insert(values).select().single()
  if (error) throw error
  return data
}

export async function updateBudget(id: string, changes: BudgetChanges): Promise<void> {
  const { error } = await supabase.from('budgets').update(changes).eq('id', id)
  if (error) throw error
}

export async function deleteBudget(id: string): Promise<void> {
  const { error } = await supabase.from('budgets').delete().eq('id', id)
  if (error) throw error
}

/** Metas ativas (as arquivadas ficam de fora). */
export async function fetchGoals(): Promise<FinancialGoal[]> {
  const { data, error } = await supabase
    .from('financial_goals')
    .select('*')
    .is('archived_at', null)
    .order('position')
    .order('name')
  if (error) throw error
  return data
}

/** Todos os aportes e resgates, de qualquer mês: o progresso soma a história toda. */
export async function fetchGoalMovements(): Promise<GoalMovement[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select('goal_id, kind, amount')
    .not('goal_id', 'is', null)
  if (error) throw error
  return data
}

export async function createGoal(values: NewFinancialGoal): Promise<FinancialGoal> {
  const { data, error } = await supabase.from('financial_goals').insert(values).select().single()
  if (error) throw error
  return data
}

export async function updateGoal(id: string, changes: FinancialGoalChanges): Promise<void> {
  const { error } = await supabase.from('financial_goals').update(changes).eq('id', id)
  if (error) throw error
}

/** Exclui a meta; os aportes ficam como lançamentos, sem a ligação. */
export async function deleteGoal(id: string): Promise<void> {
  const { error } = await supabase.from('financial_goals').delete().eq('id', id)
  if (error) throw error
}

/** Toda a wishlist: os que faltam comprar e os já comprados. */
export async function fetchWishlist(): Promise<WishlistItem[]> {
  const { data, error } = await supabase
    .from('wishlist_items')
    .select('*')
    .order('position')
    .order('created_at')
  if (error) throw error
  return data
}

export async function createWishlistItem(values: NewWishlistItem): Promise<WishlistItem> {
  const { data, error } = await supabase.from('wishlist_items').insert(values).select().single()
  if (error) throw error
  return data
}

export async function updateWishlistItem(id: string, changes: WishlistItemChanges): Promise<void> {
  const { error } = await supabase.from('wishlist_items').update(changes).eq('id', id)
  if (error) throw error
}

export async function deleteWishlistItem(id: string): Promise<void> {
  const { error } = await supabase.from('wishlist_items').delete().eq('id', id)
  if (error) throw error
}

/** Marca como comprado; com amount, lança a saída em "Compras" na data on. */
export async function purchaseWishlistItem(
  id: string,
  expense: { amount: number; on: ISODate } | null,
): Promise<void> {
  const { error } = await supabase.rpc('purchase_wishlist_item', {
    p_id: id,
    ...(expense ? { p_amount: expense.amount, p_on: expense.on } : {}),
  })
  if (error) throw error
}

/** Volta para a wishlist e apaga a saída lançada na compra. */
export async function undoWishlistPurchase(id: string): Promise<void> {
  const { error } = await supabase.rpc('undo_wishlist_purchase', { p_id: id })
  if (error) throw error
}
