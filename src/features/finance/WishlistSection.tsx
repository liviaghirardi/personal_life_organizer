import { ExternalLink, Pencil, Plus, ShoppingBag, Undo2 } from 'lucide-react'
import { useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { WishlistItem } from '../../lib/db'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { useToast } from '../../ui/useToast'
import { formatBRL, type GoalProgress } from './finance'
import { useUndoWishlistPurchase, useWishlist } from './hooks'
import { PurchaseForm } from './PurchaseForm'
import {
  PRIORITY_LABELS,
  purchasedItems,
  safeUrl,
  storeName,
  type WishProgress,
  wishlistProgress,
} from './wishlist'
import { WishlistForm } from './WishlistForm'

const PRIORITY_PILL = {
  alta: 'rose',
  media: 'butter',
  baixa: 'lilac',
} as const

/** Quantos comprados mostrar embaixo da lista. */
const RECENT_PURCHASES = 5

type Dialog = { kind: 'item'; item?: WishlistItem } | { kind: 'purchase'; item: WishlistItem }

/** Wishlist: preço, link, prioridade e quanto falta, com a meta ligada se houver. */
export function WishlistSection({ goals, today }: { goals: GoalProgress[]; today: ISODate }) {
  const wishlist = useWishlist()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const close = () => setDialog(null)
  const all = wishlist.data ?? []
  const pending = wishlistProgress(all, goals)
  const bought = purchasedItems(all).slice(0, RECENT_PURCHASES)
  const onNew = () => setDialog({ kind: 'item' })

  return (
    <Card aria-labelledby="wishlist-titulo" as="section">
      <div className="flex items-center justify-between gap-3">
        <h2 id="wishlist-titulo" className="font-display text-base font-semibold">
          Wishlist
        </h2>
        {pending.length > 0 && (
          <button
            type="button"
            onClick={onNew}
            className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Novo item
          </button>
        )}
      </div>

      {wishlist.isError ? (
        <div className="mt-3 text-sm">
          <p>Não deu para carregar sua wishlist agora.</p>
          <Button onClick={() => void wishlist.refetch()} variant="secondary" className="mt-3">
            Tentar de novo
          </Button>
        </div>
      ) : wishlist.isPending ? (
        <p className="mt-3 text-muted">Carregando…</p>
      ) : (
        <>
          {pending.length === 0 ? (
            <div className="mt-3 text-sm text-muted">
              <p>
                Anote o que quer comprar, com o preço e o link da loja. O LUNÉ mostra quanto falta
                juntar.
              </p>
              <Button onClick={onNew} variant="secondary" className="mt-3 text-plum">
                Adicionar item
              </Button>
            </div>
          ) : (
            <ul className="mt-2">
              {pending.map((p) => (
                <WishRow
                  key={p.item.id}
                  progress={p}
                  onEdit={() => setDialog({ kind: 'item', item: p.item })}
                  onBuy={() => setDialog({ kind: 'purchase', item: p.item })}
                />
              ))}
            </ul>
          )}
          {bought.length > 0 && <Purchased items={bought} />}
        </>
      )}

      {dialog?.kind === 'item' && (
        <WishlistForm
          item={dialog.item}
          items={all}
          goals={goals.map((g) => g.goal)}
          onClose={close}
        />
      )}
      {dialog?.kind === 'purchase' && (
        <PurchaseForm item={dialog.item} today={today} onClose={close} />
      )}
    </Card>
  )
}

function WishRow({
  progress: p,
  onEdit,
  onBuy,
}: {
  progress: WishProgress
  onEdit: () => void
  onBuy: () => void
}) {
  const url = safeUrl(p.item.url)
  const percent = Math.floor(p.ratio * 100)
  return (
    <li aria-label={p.item.name} className="border-b border-line-soft py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="truncate">{p.item.name}</span>
            <Badge tone={PRIORITY_PILL[p.item.priority]}>
              <span className="sr-only">Prioridade </span>
              {PRIORITY_LABELS[p.item.priority]}
            </Badge>
          </p>
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-8 items-center gap-1 text-sm text-plum underline-offset-2 hover:underline"
            >
              {storeName(url)}
              <ExternalLink size={14} strokeWidth={1.6} aria-hidden="true" />
              <span className="sr-only">(abre a loja numa nova aba)</span>
            </a>
          )}
        </div>
        <p className="text-sm">
          <span className="font-medium">{formatBRL(p.saved)}</span>
          <span className="text-muted"> de {formatBRL(p.item.price)}</span>
        </p>
        <div className="flex gap-1">
          <Button
            onClick={onBuy}
            aria-label={`Comprei ${p.item.name}`}
            variant="secondary"
            size="sm"
          >
            <ShoppingBag size={16} strokeWidth={1.6} aria-hidden="true" />
            Comprei
          </Button>
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Editar ${p.item.name}`}
            className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
          >
            <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-lavender-mist" aria-hidden="true">
        <div
          className={`h-full rounded-full ${p.ready ? 'bg-success' : 'bg-orchid'}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="mt-2 text-sm text-muted">
        {p.ready ? 'Dinheiro guardado: pode comprar' : `Faltam ${formatBRL(p.remaining)}`} ·{' '}
        {percent}%{p.goalName && ` · pela meta ${p.goalName}`}
      </p>
    </li>
  )
}

function Purchased({ items }: { items: WishlistItem[] }) {
  const undo = useUndoWishlistPurchase()
  const toast = useToast()
  return (
    <div role="group" aria-labelledby="wishlist-comprados" className="mt-4">
      <h3 id="wishlist-comprados" className="text-sm font-medium text-muted">
        Comprados
      </h3>
      <ul className="mt-1">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-3">
            <span className="min-w-0 flex-1 truncate text-muted line-through">{item.name}</span>
            <button
              type="button"
              onClick={() =>
                undo.mutate(item.id, {
                  onSuccess: () =>
                    toast.show(
                      item.transaction_id
                        ? 'Voltou para a wishlist e a saída foi apagada.'
                        : 'Voltou para a wishlist.',
                    ),
                  onError: () => toast.show('Não deu para desfazer agora. Tente de novo.'),
                })
              }
              aria-label={`Desfazer compra de ${item.name}`}
              className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
            >
              <Undo2 size={16} strokeWidth={1.6} aria-hidden="true" />
              Desfazer
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
