import { ArrowLeft, ArrowLeftRight, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { todayISO } from '../../lib/dates'
import type { AccountTransfer, BankAccount } from '../../lib/db'
import { AccountForm } from './AccountForm'
import { formatBRL, monthOf, shortDate, sumMoney } from './finance'
import { useAccountBalances, useAccounts, useMonthParam, useTransfers } from './hooks'
import { MonthNav } from './parts'
import { TransferForm } from './TransferForm'

const card = 'rounded-card border border-line bg-surface p-5'

type Dialog =
  { kind: 'account'; account?: BankAccount } | { kind: 'transfer'; transfer?: AccountTransfer }

/** Contas bancárias: saldo de hoje em cada uma e transferências do mês. */
export function AccountsPage() {
  const [today] = useState(() => todayISO())
  const [month, setMonth] = useMonthParam(today)
  const accounts = useAccounts()
  const balances = useAccountBalances(today)
  const transfers = useTransfers(month)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const close = () => setDialog(null)

  const queries = [accounts, balances, transfers]
  const loading = queries.some((q) => q.isPending)
  const failed = queries.some((q) => q.isError)
  const list = accounts.data ?? []
  const balanceOf = (id: string) => balances.data?.find((b) => b.account_id === id)?.balance ?? 0
  const nameOf = (id: string | null) => list.find((a) => a.id === id)?.name ?? 'Conta fora do LUNÉ'

  return (
    <section aria-labelledby="bancos-titulo" className="flex flex-col gap-6">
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
            id="bancos-titulo"
            className="font-display text-2xl leading-tight font-semibold md:text-3xl"
          >
            Contas bancárias
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDialog({ kind: 'account' })}
            className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium hover:border-soft-lilac"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Conta
          </button>
          {list.length > 1 && (
            <button
              type="button"
              onClick={() => setDialog({ kind: 'transfer' })}
              className="flex min-h-11 items-center gap-2 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine"
            >
              <ArrowLeftRight size={16} strokeWidth={2} aria-hidden="true" />
              Transferir
            </button>
          )}
        </div>
      </header>

      {failed ? (
        <div className={card}>
          <p>Não deu para carregar suas contas agora.</p>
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
      ) : list.length === 0 ? (
        <div className={`${card} text-sm text-muted`}>
          <p>
            Cadastre cada lugar onde fica seu dinheiro, como banco e carteira, com o saldo de hoje.
            A partir daí, entradas, saídas, pagamentos e cofrinhos atualizam o saldo.
          </p>
        </div>
      ) : (
        <>
          <section aria-labelledby="saldos-titulo" className={card}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="saldos-titulo" className="font-display text-base font-semibold">
                Saldo hoje
              </h2>
              <p className="font-display text-xl font-semibold">
                {formatBRL(sumMoney(list.map((a) => balanceOf(a.id))))}
              </p>
            </div>
            <p className="text-sm text-muted">O que está nos cofrinhos fica fora do saldo.</p>
            <ul className="mt-2">
              {list.map((a) => (
                <li
                  key={a.id}
                  aria-label={a.name}
                  className="flex flex-wrap items-center gap-x-3 border-b border-line-soft py-2 last:border-b-0"
                >
                  <div className="min-w-32 flex-1">
                    <p className="break-words">{a.name}</p>
                    {a.is_default && <p className="text-sm text-muted">Conta principal</p>}
                  </div>
                  <p className="font-medium whitespace-nowrap">{formatBRL(balanceOf(a.id))}</p>
                  <div className="flex">
                    <Link
                      to={`/financeiro/lancamentos?mes=${month}&conta=${a.id}`}
                      aria-label={`Ver lançamentos de ${a.name}`}
                      className="flex min-h-11 items-center rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
                    >
                      Lançamentos
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDialog({ kind: 'account', account: a })}
                      aria-label={`Editar conta ${a.name}`}
                      className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
                    >
                      <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="transferencias-titulo" className={card}>
            <h2 id="transferencias-titulo" className="font-display text-base font-semibold">
              Transferências
            </h2>
            <MonthNav month={month} current={monthOf(today)} onChange={setMonth} />
            {(transfers.data ?? []).length === 0 ? (
              <p className="mt-2 text-sm text-muted">
                {list.length > 1
                  ? 'Nenhuma transferência neste mês.'
                  : 'Cadastre mais uma conta para transferir entre elas.'}
              </p>
            ) : (
              <ul className="mt-2">
                {(transfers.data ?? []).map((t) => {
                  const route = `De ${nameOf(t.from_account_id)} para ${nameOf(t.to_account_id)}`
                  return (
                    <li key={t.id} className="border-b border-line-soft last:border-b-0">
                      <button
                        type="button"
                        onClick={() => setDialog({ kind: 'transfer', transfer: t })}
                        aria-label={`Editar transferência ${route}, ${formatBRL(t.amount)} em ${shortDate(t.occurred_on)}`}
                        className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:bg-porcelain"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block break-words">{route}</span>
                          <span className="block text-sm break-words text-muted">
                            {[shortDate(t.occurred_on), t.notes].filter(Boolean).join(' · ')}
                          </span>
                        </span>
                        <span className="font-medium whitespace-nowrap">{formatBRL(t.amount)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </>
      )}

      {dialog?.kind === 'account' && (
        <AccountForm
          account={dialog.account}
          balance={dialog.account ? balanceOf(dialog.account.id) : undefined}
          today={today}
          onClose={close}
        />
      )}
      {dialog?.kind === 'transfer' && (
        <TransferForm transfer={dialog.transfer} accounts={list} today={today} onClose={close} />
      )}
    </section>
  )
}
