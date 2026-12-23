import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { NewTransaction, TransactionChanges } from '../../lib/db'
import { itemKeys } from '../items/hooks'
import * as api from './api'
import { type MonthKey, monthBounds } from './finance'

export const financeKeys = {
  all: ['finance'] as const,
  transactions: (month: MonthKey) => ['finance', 'transactions', month] as const,
  bills: ['finance', 'bills'] as const,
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

export function useBills() {
  return useQuery({ queryKey: financeKeys.bills, queryFn: api.fetchBills })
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

export function useDeleteBill() {
  return useFinanceMutation((id: string) => api.deleteBill(id))
}
