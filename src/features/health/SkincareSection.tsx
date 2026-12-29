import { Check, Pencil, Plus, ShoppingBasket } from 'lucide-react'
import { useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { SkincareProduct, SkincareStep } from '../../lib/db'
import { useToast } from '../../ui/useToast'
import { useAddToShopping, usePendingShopping, useRemoveFromShopping } from '../shopping/hooks'
import { fullDate } from './doctors'
import {
  useSkincareChecks,
  useSkincareProducts,
  useSkincareSteps,
  useToggleSkincareStep,
} from './hooks'
import { ProductForm } from './ProductForm'
import {
  expiryLabel,
  type ProductAlert,
  type ProductSummary,
  productsInUse,
  ROUTINE_LABELS,
  type Routine,
  shoppingName,
  stepsOfRoutine,
} from './skincare'
import { StepForm } from './StepForm'

const card = 'rounded-card border border-line bg-surface'

const ALERT_PILL: Record<ProductAlert, { label: string; style: string }> = {
  vencido: { label: 'Vencido', style: 'bg-rose-dust text-deep-aubergine' },
  vencendo: { label: 'Vencendo', style: 'bg-butter text-deep-aubergine' },
  acabando: { label: 'Acabando', style: 'bg-lilac-wash text-plum' },
}

type Dialog =
  | { kind: 'step'; routine: Routine; step?: SkincareStep }
  | { kind: 'product'; product?: SkincareProduct }

/** Skincare: rotinas da manhã e da noite e os produtos em uso. */
export function SkincareSection({ today }: { today: ISODate }) {
  const products = useSkincareProducts()
  const steps = useSkincareSteps()
  const checks = useSkincareChecks(today)
  const shopping = usePendingShopping()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const close = () => setDialog(null)

  const queries = [products, steps, checks, shopping]
  const failed = queries.some((q) => q.isError)
  const loading = queries.some((q) => q.isPending)
  const inUse = productsInUse(products.data ?? [], today, shopping.data ?? [])
  const attention = inUse.filter((p) => p.alerts.length > 0).length

  return (
    <section aria-labelledby="skincare-titulo" className={`${card} p-5`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="skincare-titulo" className="font-display text-base font-semibold">
          Skincare
        </h2>
        {attention > 0 && (
          <p className="text-sm text-plum">
            {attention === 1 ? '1 produto pede atenção' : `${attention} produtos pedem atenção`}
          </p>
        )}
      </div>

      {failed ? (
        <div className="mt-3 text-sm">
          <p>Não deu para carregar seu skincare agora.</p>
          <button
            type="button"
            onClick={() => {
              for (const q of queries) if (q.isError) void q.refetch()
            }}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 hover:border-soft-lilac"
          >
            Tentar de novo
          </button>
        </div>
      ) : loading ? (
        <p className="mt-3 text-muted">Carregando…</p>
      ) : (
        <div className="mt-3 flex flex-col gap-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(['manha', 'noite'] as Routine[]).map((routine) => (
              <RoutineList
                key={routine}
                routine={routine}
                steps={steps.data ?? []}
                checks={checks.data ?? []}
                today={today}
                onNew={() => setDialog({ kind: 'step', routine })}
                onEdit={(step) => setDialog({ kind: 'step', routine, step })}
              />
            ))}
          </div>
          <ProductsList
            products={inUse}
            onNew={() => setDialog({ kind: 'product' })}
            onEdit={(product) => setDialog({ kind: 'product', product })}
          />
        </div>
      )}

      {dialog?.kind === 'step' && (
        <StepForm
          step={dialog.step}
          routine={dialog.routine}
          steps={steps.data ?? []}
          products={inUse.map((p) => p.product)}
          onClose={close}
        />
      )}
      {dialog?.kind === 'product' && (
        <ProductForm product={dialog.product} today={today} onClose={close} />
      )}
    </section>
  )
}

function RoutineList({
  routine,
  steps,
  checks,
  today,
  onNew,
  onEdit,
}: {
  routine: Routine
  steps: SkincareStep[]
  checks: Parameters<typeof stepsOfRoutine>[1]
  today: ISODate
  onNew: () => void
  onEdit: (step: SkincareStep) => void
}) {
  const day = stepsOfRoutine(steps, checks, routine, today)
  const toggle = useToggleSkincareStep()
  const toast = useToast()
  const done = day.filter((d) => d.done).length
  const label = ROUTINE_LABELS[routine]

  return (
    <div role="group" aria-labelledby={`rotina-${routine}`} className="rounded-xl bg-porcelain p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 id={`rotina-${routine}`} className="font-medium">
          {label}
        </h3>
        {day.length > 0 && (
          <p className="text-sm text-muted" aria-live="polite">
            {done} de {day.length}
          </p>
        )}
      </div>
      {day.length === 0 ? (
        <p className="mt-1 text-sm text-muted">
          Monte a rotina {routine === 'manha' ? 'da manhã' : 'da noite'}, passo a passo.
        </p>
      ) : (
        <ul className="mt-1">
          {day.map((d) => (
            <li key={d.step.id} className="flex items-center gap-2">
              <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={d.done}
                  onChange={() =>
                    toggle.mutate(
                      { stepId: d.step.id, day: today, done: !d.done },
                      { onError: () => toast.show('Não deu para marcar agora. Tente de novo.') },
                    )
                  }
                  aria-label={`${d.step.name} (${label.toLowerCase()})`}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="flex size-6 shrink-0 items-center justify-center rounded-full border border-line bg-surface peer-checked:border-plum peer-checked:bg-plum peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-plum"
                >
                  {d.done && <Check size={14} strokeWidth={2.5} className="text-on-accent" />}
                </span>
                <span className={d.done ? 'text-muted line-through' : ''}>{d.step.name}</span>
              </label>
              <button
                type="button"
                onClick={() => onEdit(d.step)}
                aria-label={`Editar ${d.step.name} (${label.toLowerCase()})`}
                className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-surface"
              >
                <Pencil size={14} strokeWidth={1.6} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={onNew}
        aria-label={`Novo passo na rotina ${routine === 'manha' ? 'da manhã' : 'da noite'}`}
        className="mt-1 flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm text-plum hover:bg-surface"
      >
        <Plus size={16} strokeWidth={2} aria-hidden="true" />
        Passo
      </button>
    </div>
  )
}

function ProductsList({
  products,
  onNew,
  onEdit,
}: {
  products: ProductSummary[]
  onNew: () => void
  onEdit: (product: SkincareProduct) => void
}) {
  const add = useAddToShopping()
  const remove = useRemoveFromShopping()
  const toast = useToast()

  async function toShopping(s: ProductSummary) {
    try {
      await add.mutateAsync({
        name: shoppingName(s.product),
        category: 'Skincare',
        source: 'skincare',
        skincare_product_id: s.product.id,
      })
      toast.show('Na lista de compras.')
    } catch {
      toast.show('Não deu para pôr na lista agora. Tente de novo.')
    }
  }

  async function offShopping(s: ProductSummary) {
    if (!s.shopping) return
    try {
      await remove.mutateAsync(s.shopping.id)
      toast.show('Tirado da lista de compras.')
    } catch {
      toast.show('Não deu para tirar da lista agora. Tente de novo.')
    }
  }

  return (
    <div role="group" aria-labelledby="produtos-titulo">
      <div className="flex items-center justify-between gap-3">
        <h3 id="produtos-titulo" className="font-medium">
          Produtos em uso
        </h3>
        <button
          type="button"
          onClick={onNew}
          className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
        >
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          Novo produto
        </button>
      </div>
      {products.length === 0 ? (
        <p className="mt-1 text-sm text-muted">
          Anote quando abriu cada produto e a validade. O LUNÉ avisa quando estiver vencendo ou
          acabando, e põe na lista de compras com um toque.
        </p>
      ) : (
        <ul className="mt-1">
          {products.map((s) => {
            const expiry = expiryLabel(s, fullDate)
            const meta = [
              s.product.brand,
              s.product.opened_on && `aberto em ${fullDate(s.product.opened_on)}`,
              expiry,
            ].filter(Boolean)
            return (
              <li
                key={s.product.id}
                aria-label={s.product.name}
                className="flex flex-wrap items-center gap-3 border-b border-line-soft py-3 last:border-b-0"
              >
                <div className="min-w-0 flex-1">
                  <p>{s.product.name}</p>
                  {meta.length > 0 && <p className="text-sm text-muted">{meta.join(' · ')}</p>}
                </div>
                <div className="flex flex-wrap gap-1">
                  {s.alerts.map((a) => (
                    <span
                      key={a}
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${ALERT_PILL[a].style}`}
                    >
                      {ALERT_PILL[a].label}
                    </span>
                  ))}
                </div>
                <div className="flex gap-1">
                  {s.shopping ? (
                    <button
                      type="button"
                      onClick={() => void offShopping(s)}
                      disabled={remove.isPending}
                      aria-label={`Na lista de compras: tirar ${s.product.name}`}
                      className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-success hover:bg-porcelain disabled:opacity-60"
                    >
                      <Check size={16} strokeWidth={2} aria-hidden="true" />
                      Na lista
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void toShopping(s)}
                      disabled={add.isPending}
                      aria-label={`Comprar ${s.product.name}: pôr na lista`}
                      className="flex min-h-11 items-center gap-1.5 rounded-xl border border-line px-3 text-sm hover:border-soft-lilac disabled:opacity-60"
                    >
                      <ShoppingBasket size={16} strokeWidth={1.6} aria-hidden="true" />
                      Comprar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onEdit(s.product)}
                    aria-label={`Editar ${s.product.name}`}
                    className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
                  >
                    <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
