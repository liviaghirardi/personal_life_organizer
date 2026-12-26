import { Check, Plus, Trash2, Undo2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { Meal, ShoppingItem } from '../../lib/db'
import { useToast } from '../../ui/useToast'
import { useMeals } from '../health/hooks'
import { field } from '../studies/Field'
import {
  useAddToShopping,
  useClearChecked,
  usePendingShopping,
  useRecentlyChecked,
  useRemoveFromShopping,
  useToggleShopping,
} from './hooks'
import { SOURCE_LABELS, sortPending } from './shopping'

const card = 'rounded-card border border-line bg-surface'

/** "Skincare", "Dieta · Almoço" ou nada para os itens avulsos. */
function sourceLabel(item: ShoppingItem, meals: Meal[]): string | null {
  if (item.source === 'avulso') return null
  const base = SOURCE_LABELS[item.source]
  if (item.source !== 'dieta' || !item.meal_id) return base
  const meal = meals.find((m) => m.id === item.meal_id)
  return meal ? `${base} · ${meal.name}` : base
}

/** Lista de compras: o que falta comprar e o que já foi comprado. */
export function ShoppingPage() {
  const pending = usePendingShopping()
  const checked = useRecentlyChecked()
  const meals = useMeals()
  const queries = [pending, checked]
  const failed = queries.some((q) => q.isError)
  const loading = queries.some((q) => q.isPending)
  const mealList = meals.data ?? []

  return (
    <section aria-labelledby="compras-titulo" className="flex flex-col gap-6">
      <header>
        <p className="text-sm text-muted">Lista de compras</p>
        <h1
          id="compras-titulo"
          className="mt-1 font-display text-2xl leading-tight font-semibold md:text-3xl"
        >
          O que falta em casa
        </h1>
      </header>

      <AddForm />

      {failed ? (
        <div className={`${card} p-5`}>
          <p>Não deu para carregar sua lista agora.</p>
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
          <PendingList items={sortPending(pending.data ?? [])} meals={mealList} />
          <CheckedList items={checked.data ?? []} meals={mealList} />
        </>
      )}
    </section>
  )
}

function AddForm() {
  const id = useId()
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('')
  const [error, setError] = useState<string | null>(null)
  const add = useAddToShopping()
  const toast = useToast()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const value = name.trim()
    if (!value) {
      setError('Escreva o que precisa comprar.')
      document.getElementById(`${id}-name`)?.focus()
      return
    }
    setError(null)
    try {
      await add.mutateAsync({
        name: value,
        quantity: quantity.trim() || null,
        source: 'avulso',
      })
      setName('')
      setQuantity('')
      document.getElementById(`${id}-name`)?.focus()
    } catch {
      toast.show('Não deu para adicionar agora. Tente de novo.')
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label="Adicionar à lista"
      className={`${card} flex flex-col gap-2 p-4`}
    >
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor={`${id}-name`} className="sr-only">
          Item
        </label>
        <input
          id={`${id}-name`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex.: leite, pão, sabonete"
          maxLength={200}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`${field} sm:flex-1`}
        />
        <label htmlFor={`${id}-qty`} className="sr-only">
          Quantidade (opcional)
        </label>
        <input
          id={`${id}-qty`}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          placeholder="Quantidade"
          maxLength={50}
          className={`${field} sm:w-36`}
        />
        <button
          type="submit"
          disabled={add.isPending}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-plum px-4 text-sm font-semibold text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
        >
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          Adicionar
        </button>
      </div>
      {error && (
        <p id={`${id}-error`} className="text-sm text-plum">
          {error}
        </p>
      )}
    </form>
  )
}

function ItemText({ item, meals, done }: { item: ShoppingItem; meals: Meal[]; done?: boolean }) {
  const origin = sourceLabel(item, meals)
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
      <span className={done ? 'text-muted line-through' : ''}>{item.name}</span>
      {item.quantity && <span className="text-sm text-muted">{item.quantity}</span>}
      {origin && (
        <span className="rounded-full bg-lavender-mist px-2 py-0.5 text-xs text-plum">
          <span className="sr-only">, vem de </span>
          {origin}
        </span>
      )}
    </span>
  )
}

function PendingList({ items, meals }: { items: ShoppingItem[]; meals: Meal[] }) {
  const toggle = useToggleShopping()
  const remove = useRemoveFromShopping()
  const toast = useToast()

  return (
    <section aria-labelledby="pendentes-titulo" className={`${card} p-5`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="pendentes-titulo" className="font-display text-base font-semibold">
          Para comprar
        </h2>
        {items.length > 0 && (
          <p className="text-sm text-muted" aria-live="polite">
            {items.length === 1 ? '1 item' : `${items.length} itens`}
          </p>
        )}
      </div>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          Nada pendente. Adicione o que faltar aqui, ou mande da dieta e do skincare.
        </p>
      ) : (
        <ul className="mt-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-2 border-b border-line-soft py-1 last:border-b-0"
            >
              <label className="flex min-h-12 flex-1 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={false}
                  onChange={() =>
                    toggle.mutate(
                      { item, checked: true },
                      { onError: () => toast.show('Não deu para marcar agora. Tente de novo.') },
                    )
                  }
                  aria-label={`Comprei ${item.name}`}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="flex size-6 shrink-0 items-center justify-center rounded-full border border-line peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-plum"
                />
                <ItemText item={item} meals={meals} />
              </label>
              <button
                type="button"
                onClick={() =>
                  remove.mutate(item.id, {
                    onError: () => toast.show('Não deu para tirar da lista. Tente de novo.'),
                  })
                }
                aria-label={`Tirar ${item.name} da lista`}
                className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
              >
                <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function CheckedList({ items, meals }: { items: ShoppingItem[]; meals: Meal[] }) {
  const toggle = useToggleShopping()
  const clear = useClearChecked()
  const toast = useToast()
  const [confirming, setConfirming] = useState(false)

  if (items.length === 0) return null

  return (
    <section aria-labelledby="comprados-titulo" className={`${card} p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="comprados-titulo" className="font-display text-base font-semibold">
          Comprados
        </h2>
        {confirming ? (
          <div role="group" aria-label="Confirmar limpeza" className="flex items-center gap-2">
            <span className="text-sm">Apagar todos os comprados?</span>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="min-h-11 rounded-xl px-3 text-sm"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={clear.isPending}
              onClick={() =>
                clear.mutate(undefined, {
                  onSuccess: () => {
                    setConfirming(false)
                    toast.show('Comprados apagados.')
                  },
                  onError: () => toast.show('Não deu para limpar agora. Tente de novo.'),
                })
              }
              className="min-h-11 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
            >
              Apagar
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="min-h-11 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
          >
            Limpar comprados
          </button>
        )}
      </div>
      <ul className="mt-2">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex items-center gap-3 border-b border-line-soft py-1 last:border-b-0"
          >
            <span
              aria-hidden="true"
              className="flex size-6 shrink-0 items-center justify-center rounded-full border border-plum bg-plum"
            >
              <Check size={14} strokeWidth={2.5} className="text-on-accent" />
            </span>
            <span className="flex min-h-12 flex-1 items-center">
              <ItemText item={item} meals={meals} done />
            </span>
            <button
              type="button"
              onClick={() =>
                toggle.mutate(
                  { item, checked: false },
                  { onError: () => toast.show('Não deu para voltar o item. Tente de novo.') },
                )
              }
              aria-label={`Voltar ${item.name} para a lista`}
              className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
            >
              <Undo2 size={16} strokeWidth={1.6} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
