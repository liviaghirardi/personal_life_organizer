import { ArrowDownUp, Pencil, Plus } from 'lucide-react'
import type { SavingsPot } from '../../lib/db'
import { Button } from '../../ui/Button'
import { formatBRL, NO_POT_NAME, type PotBalance, sumMoney } from './finance'

/** Cofrinhos: quanto há separado em cada um, sem valor-alvo nem data. */
export function PotsSection({
  balances,
  onNew,
  onEdit,
  onMove,
}: {
  balances: PotBalance[]
  onNew: () => void
  onEdit: (pot: SavingsPot) => void
  onMove: (pot: SavingsPot | null) => void
}) {
  return (
    <section
      aria-labelledby="cofrinhos-titulo"
      className="rounded-card border border-line bg-surface p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="cofrinhos-titulo" className="font-display text-base font-semibold">
          Cofrinhos
        </h2>
        {balances.length > 0 && (
          <button
            type="button"
            onClick={onNew}
            className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Novo cofrinho
          </button>
        )}
      </div>

      {balances.length === 0 ? (
        <div className="mt-3 text-sm text-muted">
          <p>
            Separe dinheiro sem precisar de meta nem de prazo. O que você guarda aqui conta como
            reserva, não como gasto.
          </p>
          <Button onClick={onNew} variant="secondary" className="mt-3 text-plum">
            Criar cofrinho
          </Button>
        </div>
      ) : (
        <>
          <p>
            <span className="font-display text-2xl font-semibold">
              {formatBRL(sumMoney(balances.map((b) => b.saved)))}
            </span>{' '}
            <span className="text-sm text-muted">guardados no total</span>
          </p>
          <ul className="mt-2">
            {balances.map(({ pot, saved }) => {
              const name = pot?.name ?? NO_POT_NAME
              return (
                <li
                  key={pot?.id ?? 'sem'}
                  aria-label={name}
                  className="flex flex-wrap items-center gap-3 border-b border-line-soft py-3 last:border-b-0"
                >
                  <p className="min-w-40 flex-1 break-words">{name}</p>
                  <p className="font-medium">{formatBRL(saved)}</p>
                  <div className="flex gap-1">
                    <Button
                      onClick={() => onMove(pot)}
                      aria-label={`Movimentar ${name}`}
                      variant="secondary"
                      size="sm"
                    >
                      <ArrowDownUp size={16} strokeWidth={1.6} aria-hidden="true" />
                      Movimentar
                    </Button>
                    {pot && (
                      <button
                        type="button"
                        onClick={() => onEdit(pot)}
                        aria-label={`Editar cofrinho ${name}`}
                        className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
                      >
                        <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
