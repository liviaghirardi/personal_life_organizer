import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import type { AccountBalance, BankAccount } from '../../lib/db'
import { formatBRL, type MonthKey, sumMoney } from './finance'

/** Saldo de hoje nas contas bancárias. */
export function AccountsSection({
  accounts,
  balances,
  month,
}: {
  accounts: BankAccount[]
  balances: AccountBalance[]
  month: MonthKey
}) {
  const balanceOf = (id: string) => balances.find((b) => b.account_id === id)?.balance ?? 0
  return (
    <section
      aria-labelledby="contas-bancarias-titulo"
      className="rounded-card border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="contas-bancarias-titulo" className="font-display text-base font-semibold">
          Contas bancárias
        </h2>
        <Link
          to={`/financeiro/bancos?mes=${month}`}
          className="-ml-3 flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain sm:ml-0"
        >
          {accounts.length > 0 ? 'Ver contas e transferências' : 'Cadastrar conta bancária'}
          <ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" />
        </Link>
      </div>
      {accounts.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          Cadastre onde fica seu dinheiro para acompanhar o saldo de cada conta.
        </p>
      ) : (
        <>
          <p className="text-sm text-muted">
            {formatBRL(sumMoney(accounts.map((a) => balanceOf(a.id))))} hoje, fora os cofrinhos
          </p>
          <ul className="mt-1">
            {accounts.map((a) => (
              <li
                key={a.id}
                className="flex min-h-11 items-center gap-3 border-b border-line-soft py-2 last:border-b-0"
              >
                <span className="min-w-0 flex-1 break-words">{a.name}</span>
                <span className="font-medium whitespace-nowrap">{formatBRL(balanceOf(a.id))}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
