import type {
  AccountBalance,
  AccountTransfer,
  AccountTransferChanges,
  BankAccount,
  BankAccountChanges,
  BillPlan,
  CardPurchase,
  CardPurchaseChanges,
  CreditCard,
  NewCardPurchase,
  NewWishlistItem,
  WishlistItem,
  WishlistItemChanges,
  Budget,
  BudgetChanges,
  FinancialGoal,
  FinancialGoalChanges,
  NewBudget,
  NewFinancialGoal,
  NewSavingsPot,
  NewAccountTransfer,
  NewBankAccount,
  NewBillPlan,
  NewTransaction,
  RecurringBill,
  RecurringBillWithItem,
  SavingsPot,
  SavingsPotChanges,
  Transaction,
  TransactionChanges,
} from '../../lib/db'
import type { ISODate } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import type { ImportedPurchase } from './cardImport'
import type { ReserveMovement } from './finance'
import type { StatementInput } from './statement'

/**
 * Lançamentos com data no período e pagamentos de contas que vencem nele
 * (uma conta de dezembro paga em novembro ainda aparece como paga em dezembro).
 */
export async function fetchTransactions(from: ISODate, to: ISODate): Promise<Transaction[]> {
  const all: Transaction[] = []
  // O banco devolve no máximo 1000 por vez.
  for (;;) {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .or(
        `and(occurred_on.gte.${from},occurred_on.lte.${to}),and(bill_due_on.gte.${from},bill_due_on.lte.${to})`,
      )
      .order('occurred_on', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id')
      .range(all.length, all.length + PAGE - 1)
    if (error) throw error
    all.push(...data)
    if (data.length < PAGE) return all
  }
}

export async function createTransaction(values: NewTransaction): Promise<Transaction> {
  const { data, error } = await supabase.from('transactions').insert(values).select().single()
  if (error) throw error
  return data
}

/**
 * Linhas do extrato, de uma vez: ou entram todas, ou nenhuma. `replace` são os
 * lançamentos comuns que elas corrigem.
 */
export async function importStatement(
  accountId: string | null,
  rows: StatementInput[],
  replace: string[],
): Promise<void> {
  const { error } = await supabase.rpc('import_statement', {
    p_account_id: accountId,
    p_rows: rows,
    p_replace: replace,
  })
  if (error) throw error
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
  /** Carnê ou boleto parcelado: total de parcelas e mês da última, no dia 1. */
  installments: { total: number; last: ISODate } | null
}

/** Todos os pagamentos de contas, do vencimento mais recente para o mais antigo. */
export async function fetchBillPayments(): Promise<Transaction[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select('*')
    .not('bill_id', 'is', null)
    .order('bill_due_on', { ascending: false })
  if (error) throw error
  return data
}

export async function fetchBillPlans(): Promise<BillPlan[]> {
  const { data, error } = await supabase
    .from('bill_plans')
    .select('*')
    .order('due_on', { ascending: false })
  if (error) throw error
  return data
}

/** Cria ou troca a data prevista de um vencimento. */
export async function saveBillPlan(plan: NewBillPlan): Promise<void> {
  const { error } = await supabase.from('bill_plans').upsert(plan, { onConflict: 'bill_id,due_on' })
  if (error) throw error
}

export async function deleteBillPlan(plan: { bill_id: string; due_on: ISODate }): Promise<void> {
  const { error } = await supabase
    .from('bill_plans')
    .delete()
    .eq('bill_id', plan.bill_id)
    .eq('due_on', plan.due_on)
  if (error) throw error
}

export type OneOffInput = {
  name: string
  amount: number
  dueOn: ISODate
  category: string | null
}

/** Cria um gasto variável e o item, sem repetição, na agenda. */
export async function createOneOffBill(
  input: OneOffInput & { remindDays: number; plannedOn: ISODate | null },
): Promise<RecurringBill> {
  const { data, error } = await supabase.rpc('create_one_off_bill', {
    p_name: input.name,
    p_amount: input.amount,
    p_due_on: input.dueOn,
    p_category: input.category ?? undefined,
    p_remind_days: input.remindDays,
    p_planned_on: input.plannedOn ?? undefined,
  })
  if (error) throw error
  return data
}

export async function updateOneOffBill(id: string, input: OneOffInput): Promise<RecurringBill> {
  const { data, error } = await supabase.rpc('update_one_off_bill', {
    p_id: id,
    p_name: input.name,
    p_amount: input.amount,
    p_due_on: input.dueOn,
    p_category: input.category ?? undefined,
  })
  if (error) throw error
  return data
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
    p_installments: input.installments?.total,
    p_last_installment: input.installments?.last,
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
    p_installments: input.installments?.total,
    p_last_installment: input.installments?.last,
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

/** Tudo que foi guardado e retirado, de qualquer mês: o saldo soma a história toda. */
export async function fetchReserveMovements(): Promise<ReserveMovement[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select('goal_id, pot_id, kind, amount')
    .eq('is_reserve', true)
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

export async function fetchPots(): Promise<SavingsPot[]> {
  const { data, error } = await supabase
    .from('savings_pots')
    .select('*')
    .order('position')
    .order('name')
  if (error) throw error
  return data
}

export async function createPot(values: NewSavingsPot): Promise<SavingsPot> {
  const { data, error } = await supabase.from('savings_pots').insert(values).select().single()
  if (error) throw error
  return data
}

export async function updatePot(id: string, changes: SavingsPotChanges): Promise<void> {
  const { error } = await supabase.from('savings_pots').update(changes).eq('id', id)
  if (error) throw error
}

/** Exclui o cofrinho; o que foi guardado continua como reserva, sem cofrinho. */
export async function deletePot(id: string): Promise<void> {
  const { error } = await supabase.from('savings_pots').delete().eq('id', id)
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

export async function fetchCards(): Promise<CreditCard[]> {
  const { data, error } = await supabase.from('credit_cards').select('*').order('name')
  if (error) throw error
  return data
}

export type CardInput = {
  name: string
  closingDay: number
  dueDay: number
  nextDue: ISODate
  limit: number | null
  /** Cashback acumulado, ainda não resgatado. */
  cashback: number
}

/** Cria o cartão, a fatura mensal e o item dela na agenda. */
export async function createCard(input: CardInput): Promise<CreditCard> {
  const { data, error } = await supabase.rpc('create_credit_card', {
    p_name: input.name,
    p_closing_day: input.closingDay,
    p_due_day: input.dueDay,
    p_first_due: input.nextDue,
    p_credit_limit: input.limit ?? undefined,
    p_cashback_balance: input.cashback,
  })
  if (error) throw error
  return data
}

export async function updateCard(id: string, input: CardInput): Promise<CreditCard> {
  const { data, error } = await supabase.rpc('update_credit_card', {
    p_id: id,
    p_name: input.name,
    p_closing_day: input.closingDay,
    p_due_day: input.dueDay,
    p_next_due: input.nextDue,
    p_credit_limit: input.limit ?? undefined,
    p_cashback_balance: input.cashback,
  })
  if (error) throw error
  return data
}

/** Exclui o cartão, as compras e a fatura; os pagamentos ficam como saídas. */
export async function deleteCard(id: string): Promise<void> {
  const { error } = await supabase.from('credit_cards').delete().eq('id', id)
  if (error) throw error
}

const PAGE = 1000

/** Compras com alguma parcela em fatura a partir do dia 1 informado. */
export async function fetchCardPurchases(fromInvoice: ISODate): Promise<CardPurchase[]> {
  const all: CardPurchase[] = []
  // O banco devolve no máximo 1000 por vez.
  for (;;) {
    const { data, error } = await supabase
      .from('card_purchases')
      .select('*')
      .gte('last_invoice', fromInvoice)
      .order('purchased_on', { ascending: false })
      .order('id')
      .range(all.length, all.length + PAGE - 1)
    if (error) throw error
    all.push(...data)
    if (data.length < PAGE) return all
  }
}

export async function createCardPurchase(values: NewCardPurchase): Promise<void> {
  const { error } = await supabase.from('card_purchases').insert(values)
  if (error) throw error
}

/** Compras da fatura, de uma vez; `replace` são as avulsas que elas cobrem. */
export async function importCardPurchases(
  cardId: string,
  purchases: ImportedPurchase[],
  replace: string[],
): Promise<number> {
  const { data, error } = await supabase.rpc('import_card_purchases', {
    p_card_id: cardId,
    p_purchases: purchases,
    p_replace: replace,
  })
  if (error) throw error
  return data
}

export async function updateCardPurchase(id: string, changes: CardPurchaseChanges): Promise<void> {
  const { error } = await supabase.from('card_purchases').update(changes).eq('id', id)
  if (error) throw error
}

export async function deleteCardPurchase(id: string): Promise<void> {
  const { error } = await supabase.from('card_purchases').delete().eq('id', id)
  if (error) throw error
}

/** Contas bancárias, com a principal primeiro. */
export async function fetchAccounts(): Promise<BankAccount[]> {
  const { data, error } = await supabase
    .from('bank_accounts')
    .select('*')
    .order('is_default', { ascending: false })
    .order('name')
  if (error) throw error
  return data
}

/** Saldo de cada conta até o dia; lançamentos futuros ainda não contam. */
export async function fetchAccountBalances(until: ISODate): Promise<AccountBalance[]> {
  const { data, error } = await supabase.rpc('account_balances', { p_until: until })
  if (error) throw error
  return data
}

export async function createAccount(values: NewBankAccount): Promise<void> {
  const { error } = await supabase.from('bank_accounts').insert(values)
  if (error) throw error
}

export async function updateAccount(id: string, changes: BankAccountChanges): Promise<void> {
  const { error } = await supabase.from('bank_accounts').update(changes).eq('id', id)
  if (error) throw error
}

/** Exclui a conta; os lançamentos ficam sem conta. */
export async function deleteAccount(id: string): Promise<void> {
  const { error } = await supabase.from('bank_accounts').delete().eq('id', id)
  if (error) throw error
}

export async function fetchTransfers(from: ISODate, to: ISODate): Promise<AccountTransfer[]> {
  const { data, error } = await supabase
    .from('account_transfers')
    .select('*')
    .gte('occurred_on', from)
    .lte('occurred_on', to)
    .order('occurred_on', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function createTransfer(values: NewAccountTransfer): Promise<void> {
  const { error } = await supabase.from('account_transfers').insert(values)
  if (error) throw error
}

export async function updateTransfer(id: string, changes: AccountTransferChanges): Promise<void> {
  const { error } = await supabase.from('account_transfers').update(changes).eq('id', id)
  if (error) throw error
}

export async function deleteTransfer(id: string): Promise<void> {
  const { error } = await supabase.from('account_transfers').delete().eq('id', id)
  if (error) throw error
}
