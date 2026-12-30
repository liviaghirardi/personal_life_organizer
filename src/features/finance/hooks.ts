import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import type {
  AccountTransferChanges,
  BankAccountChanges,
  NewWishlistItem,
  WishlistItemChanges,
  BudgetChanges,
  FinancialGoalChanges,
  NewBudget,
  NewFinancialGoal,
  NewSavingsPot,
  CardPurchaseChanges,
  NewAccountTransfer,
  NewBankAccount,
  NewBillPlan,
  NewCardPurchase,
  NewTransaction,
  SavingsPotChanges,
  TransactionChanges,
} from '../../lib/db'
import type { ISODate } from '../../lib/dates'
import { itemKeys } from '../items/hooks'
import * as api from './api'
import type { ImportedPurchase } from './cardImport'
import type { StatementInput } from './statement'
import { addMonths, type MonthKey, monthBounds, monthOf, OVERDUE_MONTHS } from './finance'

export const financeKeys = {
  all: ['finance'] as const,
  transactions: (month: MonthKey) => ['finance', 'transactions', month] as const,
  bills: ['finance', 'bills'] as const,
  accounts: ['finance', 'accounts'] as const,
  accountBalances: (until: ISODate) => ['finance', 'account-balances', until] as const,
  transfers: (month: MonthKey) => ['finance', 'transfers', month] as const,
  cards: ['finance', 'cards'] as const,
  cardPurchases: (from: ISODate) => ['finance', 'card-purchases', from] as const,
  billPayments: ['finance', 'bill-payments'] as const,
  billPlans: ['finance', 'bill-plans'] as const,
  budgets: ['finance', 'budgets'] as const,
  goals: ['finance', 'goals'] as const,
  pots: ['finance', 'pots'] as const,
  reserveMovements: ['finance', 'reserve-movements'] as const,
  wishlist: ['finance', 'wishlist'] as const,
}

export function useMonthTransactions(month: MonthKey) {
  return useQuery({
    queryKey: financeKeys.transactions(month),
    queryFn: () => {
      const { from, to } = monthBounds(month)
      return api.fetchTransactions(from, to)
    },
  })
}

/** Lançamentos de vários meses, para comparar um com o outro. */
export function useTransactionsBetween(from: MonthKey, to: MonthKey) {
  return useQuery({
    queryKey: financeKeys.transactions(`${from}/${to}`),
    queryFn: () => api.fetchTransactions(monthBounds(from).from, monthBounds(to).to),
  })
}

export function useBills() {
  return useQuery({ queryKey: financeKeys.bills, queryFn: api.fetchBills })
}

export function useBillPayments() {
  return useQuery({ queryKey: financeKeys.billPayments, queryFn: api.fetchBillPayments })
}

export function useBillPlans() {
  return useQuery({ queryKey: financeKeys.billPlans, queryFn: api.fetchBillPlans })
}

export function useBudgets() {
  return useQuery({ queryKey: financeKeys.budgets, queryFn: api.fetchBudgets })
}

export function useGoals() {
  return useQuery({ queryKey: financeKeys.goals, queryFn: api.fetchGoals })
}

export function usePots() {
  return useQuery({ queryKey: financeKeys.pots, queryFn: api.fetchPots })
}

export function useReserveMovements() {
  return useQuery({
    queryKey: financeKeys.reserveMovements,
    queryFn: api.fetchReserveMovements,
  })
}

export function useWishlist() {
  return useQuery({ queryKey: financeKeys.wishlist, queryFn: api.fetchWishlist })
}

/**
 * Pagar uma conta conclui o item na agenda (e criar ou mudar a conta mexe no
 * item), então toda mudança aqui também atualiza a agenda.
 */
function useFinanceMutation<T, R>(fn: (vars: T) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: financeKeys.all }),
        qc.invalidateQueries({ queryKey: itemKeys.all }),
        qc.invalidateQueries({ queryKey: itemKeys.completionsAll }),
      ]),
  })
}

export function useCreateTransaction() {
  return useFinanceMutation((values: NewTransaction) => api.createTransaction(values))
}

export function useImportStatement() {
  return useFinanceMutation(
    (input: { accountId: string | null; rows: StatementInput[]; replace: string[] }) =>
      api.importStatement(input.accountId, input.rows, input.replace),
  )
}

/** O que já está registrado no período do extrato, para achar duplicados. */
export function useExistingMovements(range: { from: ISODate; to: ISODate } | null) {
  return useQuery({
    queryKey: ['finance', 'import-existing', range?.from, range?.to] as const,
    queryFn: async () => {
      const { from, to } = range!
      const [transactions, transfers] = await Promise.all([
        api.fetchTransactions(from, to),
        api.fetchTransfers(from, to),
      ])
      return { transactions, transfers }
    },
    enabled: range !== null,
  })
}

export function useUpdateTransaction() {
  return useFinanceMutation(({ id, changes }: { id: string; changes: TransactionChanges }) =>
    api.updateTransaction(id, changes),
  )
}

export function useDeleteTransaction() {
  return useFinanceMutation((id: string) => api.deleteTransaction(id))
}

export function useCreateBill() {
  return useFinanceMutation((input: Parameters<typeof api.createBill>[0]) => api.createBill(input))
}

export function useUpdateBill() {
  return useFinanceMutation(
    ({ id, input }: { id: string; input: Parameters<typeof api.updateBill>[1] }) =>
      api.updateBill(id, input),
  )
}

export function useCreateOneOffBill() {
  return useFinanceMutation((input: Parameters<typeof api.createOneOffBill>[0]) =>
    api.createOneOffBill(input),
  )
}

export function useUpdateOneOffBill() {
  return useFinanceMutation(({ id, input }: { id: string; input: api.OneOffInput }) =>
    api.updateOneOffBill(id, input),
  )
}

export function useDeleteBill() {
  return useFinanceMutation((id: string) => api.deleteBill(id))
}

/** Orçamentos não mexem na agenda: só o Financeiro precisa recarregar. */
function useBudgetMutation<T, R>(fn: (vars: T) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: financeKeys.budgets }),
  })
}

export function useCreateBudget() {
  return useBudgetMutation((values: NewBudget) => api.createBudget(values))
}

export function useUpdateBudget() {
  return useBudgetMutation(({ id, changes }: { id: string; changes: BudgetChanges }) =>
    api.updateBudget(id, changes),
  )
}

export function useDeleteBudget() {
  return useBudgetMutation((id: string) => api.deleteBudget(id))
}

/**
 * Excluir uma meta ou um cofrinho tira a ligação do que foi guardado, então os
 * lançamentos também recarregam; a agenda não muda.
 */
function useGoalMutation<T, R>(fn: (vars: T) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: financeKeys.all }),
  })
}

export function useSaveBillPlan() {
  return useGoalMutation((plan: NewBillPlan) => api.saveBillPlan(plan))
}

export function useDeleteBillPlan() {
  return useGoalMutation((plan: { bill_id: string; due_on: ISODate }) => api.deleteBillPlan(plan))
}

export function useCreateGoal() {
  return useGoalMutation((values: NewFinancialGoal) => api.createGoal(values))
}

export function useUpdateGoal() {
  return useGoalMutation(({ id, changes }: { id: string; changes: FinancialGoalChanges }) =>
    api.updateGoal(id, changes),
  )
}

export function useDeleteGoal() {
  return useGoalMutation((id: string) => api.deleteGoal(id))
}

export function useCreatePot() {
  return useGoalMutation((values: NewSavingsPot) => api.createPot(values))
}

export function useUpdatePot() {
  return useGoalMutation(({ id, changes }: { id: string; changes: SavingsPotChanges }) =>
    api.updatePot(id, changes),
  )
}

export function useDeletePot() {
  return useGoalMutation((id: string) => api.deletePot(id))
}

export function useCreateWishlistItem() {
  return useFinanceMutation((values: NewWishlistItem) => api.createWishlistItem(values))
}

export function useUpdateWishlistItem() {
  return useFinanceMutation(({ id, changes }: { id: string; changes: WishlistItemChanges }) =>
    api.updateWishlistItem(id, changes),
  )
}

export function useDeleteWishlistItem() {
  return useFinanceMutation((id: string) => api.deleteWishlistItem(id))
}

export function usePurchaseWishlistItem() {
  return useFinanceMutation(
    ({ id, expense }: { id: string; expense: { amount: number; on: ISODate } | null }) =>
      api.purchaseWishlistItem(id, expense),
  )
}

export function useUndoWishlistPurchase() {
  return useFinanceMutation((id: string) => api.undoWishlistPurchase(id))
}

/** Mês mostrado, guardado no endereço (?mes=AAAA-MM) para ir e voltar entre as telas. */
export function useMonthParam(today: ISODate): [MonthKey, (month: MonthKey) => void] {
  const [params, setParams] = useSearchParams()
  const asked = params.get('mes')
  const month = asked && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : monthOf(today)
  return [month, (next) => setParams({ mes: next }, { replace: true })]
}

export function useCards() {
  return useQuery({ queryKey: financeKeys.cards, queryFn: api.fetchCards })
}

/**
 * Compras que interessam ao mês mostrado e ao de hoje, com folga para as
 * faturas em aberto de meses anteriores.
 */
export function useCardPurchases(month: MonthKey, today: ISODate) {
  const oldest = month < monthOf(today) ? month : monthOf(today)
  return useCardPurchasesFrom(addMonths(oldest, -OVERDUE_MONTHS))
}

/** Compras com alguma parcela em faturas deste mês em diante. */
export function useCardPurchasesFrom(month: MonthKey) {
  const from = `${month}-01`
  return useQuery({
    queryKey: financeKeys.cardPurchases(from),
    queryFn: () => api.fetchCardPurchases(from),
  })
}

export function useCreateCard() {
  return useFinanceMutation((input: api.CardInput) => api.createCard(input))
}

export function useUpdateCard() {
  return useFinanceMutation(({ id, input }: { id: string; input: api.CardInput }) =>
    api.updateCard(id, input),
  )
}

export function useDeleteCard() {
  return useFinanceMutation((id: string) => api.deleteCard(id))
}

/** Tudo o que já foi comprado nos cartões, para comparar com a fatura importada. */
export function useCardHistory() {
  const from = '0001-01-01'
  return useQuery({
    queryKey: financeKeys.cardPurchases(from),
    queryFn: () => api.fetchCardPurchases(from),
  })
}

export function useImportCardPurchases() {
  return useGoalMutation(
    (input: { cardId: string; purchases: ImportedPurchase[]; replace: string[] }) =>
      api.importCardPurchases(input.cardId, input.purchases, input.replace),
  )
}

export function useCreateCardPurchase() {
  return useGoalMutation((values: NewCardPurchase) => api.createCardPurchase(values))
}

export function useUpdateCardPurchase() {
  return useGoalMutation(({ id, changes }: { id: string; changes: CardPurchaseChanges }) =>
    api.updateCardPurchase(id, changes),
  )
}

export function useDeleteCardPurchase() {
  return useGoalMutation((id: string) => api.deleteCardPurchase(id))
}

export function useAccounts() {
  return useQuery({ queryKey: financeKeys.accounts, queryFn: api.fetchAccounts })
}

export function useAccountBalances(today: ISODate) {
  return useQuery({
    queryKey: financeKeys.accountBalances(today),
    queryFn: () => api.fetchAccountBalances(today),
  })
}

export function useTransfers(month: MonthKey) {
  return useQuery({
    queryKey: financeKeys.transfers(month),
    queryFn: () => {
      const { from, to } = monthBounds(month)
      return api.fetchTransfers(from, to)
    },
  })
}

/**
 * Conta escolhida num formulário. Ao criar (sem `current`), começa na principal.
 * `values` entra no que é salvo; vazio enquanto não há contas cadastradas.
 */
export function useAccountChoice(current?: string | null) {
  const accounts = useAccounts().data ?? []
  const [chosen, setChosen] = useState(current === undefined ? undefined : (current ?? ''))
  const value = chosen ?? accounts.find((a) => a.is_default)?.id ?? ''
  return {
    accounts,
    value,
    onChange: setChosen,
    values: accounts.length > 0 ? { account_id: value || null } : {},
  }
}

export function useCreateAccount() {
  return useGoalMutation((values: NewBankAccount) => api.createAccount(values))
}

export function useUpdateAccount() {
  return useGoalMutation(({ id, changes }: { id: string; changes: BankAccountChanges }) =>
    api.updateAccount(id, changes),
  )
}

export function useDeleteAccount() {
  return useGoalMutation((id: string) => api.deleteAccount(id))
}

export function useCreateTransfer() {
  return useGoalMutation((values: NewAccountTransfer) => api.createTransfer(values))
}

export function useUpdateTransfer() {
  return useGoalMutation(({ id, changes }: { id: string; changes: AccountTransferChanges }) =>
    api.updateTransfer(id, changes),
  )
}

export function useDeleteTransfer() {
  return useGoalMutation((id: string) => api.deleteTransfer(id))
}
