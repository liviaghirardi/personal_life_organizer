import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { FinancialGoal, WishlistItem, WishlistPriority } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { fromCents, moneyInput, parseMoney } from './finance'
import { useCreateWishlistItem, useDeleteWishlistItem, useUpdateWishlistItem } from './hooks'
import { normalizeUrl, PRIORITY_LABELS } from './wishlist'

type Draft = {
  name: string
  price: string
  url: string
  priority: WishlistPriority
  goalId: string
  saved: string
}
type Errors = Partial<Record<'name' | 'price' | 'url' | 'saved', string>>

/** Criar ou editar um item da wishlist. */
export function WishlistForm({
  item,
  items,
  goals,
  onClose,
}: {
  item?: WishlistItem
  /** Toda a wishlist, para a posição do item novo. */
  items: WishlistItem[]
  goals: FinancialGoal[]
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<Draft>(() => ({
    name: item?.name ?? '',
    price: item ? moneyInput(item.price) : '',
    url: item?.url ?? '',
    priority: item?.priority ?? 'media',
    goalId: item?.goal_id ?? '',
    saved: item && item.saved_amount > 0 ? moneyInput(item.saved_amount) : '',
  }))
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateWishlistItem()
  const update = useUpdateWishlistItem()
  const remove = useDeleteWishlistItem()
  const toast = useToast()
  const saving = create.isPending || update.isPending

  const set =
    <K extends keyof Draft>(key: K) =>
    (value: Draft[K]) => {
      setDraft((d) => ({ ...d, [key]: value }))
      setErrors((e) => (key in e ? { ...e, [key]: undefined } : e))
    }
  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  function validate(): Errors {
    const found: Errors = {}
    if (!draft.name.trim()) found.name = 'O que você quer comprar?'
    if (!draft.price.trim()) found.price = 'Quanto custa?'
    else if (!parseMoney(draft.price)) found.price = 'Use um valor como 350,00.'
    if (draft.url.trim()) {
      const url = normalizeUrl(draft.url)
      if (!url || url.length > 2000)
        found.url = 'Cole o endereço da loja, como loja.com.br/produto.'
    }
    if (!draft.goalId && draft.saved.trim() && parseMoney(draft.saved) === null)
      found.saved = 'Use um valor como 100,00, ou deixe em branco.'
    return found
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found = validate()
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const values = {
      name: draft.name.trim(),
      price: fromCents(parseMoney(draft.price) ?? 0),
      url: normalizeUrl(draft.url),
      priority: draft.priority,
      goal_id: draft.goalId || null,
      // Com meta, o valor guardado vem dos aportes dela.
      saved_amount:
        !draft.goalId && draft.saved.trim() ? fromCents(parseMoney(draft.saved) ?? 0) : 0,
    }
    try {
      if (item) {
        await update.mutateAsync({ id: item.id, changes: values })
        toast.show('Item atualizado.')
      } else {
        const position = items.reduce((max, i) => Math.max(max, i.position + 1), 0)
        await create.mutateAsync({ ...values, position })
        toast.show('Na wishlist.')
      }
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  async function onDelete() {
    if (!item) return
    try {
      await remove.mutateAsync(item.id)
      toast.show('Item excluído da wishlist.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={item ? 'Editar item' : 'Novo item na wishlist'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field id={`${id}-name`} label="O que é" error={errors.name}>
          <input
            {...a11y('name')}
            data-autofocus
            value={draft.name}
            onChange={(e) => set('name')(e.target.value)}
            maxLength={200}
            placeholder="Ex.: Tênis de corrida, fone sem fio"
            className={field}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-price`} label="Preço (R$)" error={errors.price}>
            <input
              {...a11y('price')}
              inputMode="decimal"
              value={draft.price}
              onChange={(e) => set('price')(e.target.value)}
              maxLength={16}
              placeholder="0,00"
              className={field}
            />
          </Field>
          <Field id={`${id}-priority`} label="Prioridade">
            <select
              id={`${id}-priority`}
              value={draft.priority}
              onChange={(e) => set('priority')(e.target.value as WishlistPriority)}
              className={field}
            >
              {(Object.keys(PRIORITY_LABELS) as WishlistPriority[]).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p]}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field id={`${id}-url`} label="Link da loja" optional error={errors.url}>
          <input
            {...a11y('url')}
            type="url"
            inputMode="url"
            value={draft.url}
            onChange={(e) => set('url')(e.target.value)}
            maxLength={2000}
            placeholder="https://"
            className={field}
          />
        </Field>
        <Field id={`${id}-goal`} label="Guardando numa meta">
          <select
            id={`${id}-goal`}
            value={draft.goalId}
            onChange={(e) => set('goalId')(e.target.value)}
            aria-describedby={`${id}-goal-hint`}
            className={field}
          >
            <option value="">Não, anoto à mão</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <p id={`${id}-goal-hint`} className="text-sm text-muted">
            Com uma meta, o valor guardado vem dos aportes dela.
          </p>
        </Field>
        {!draft.goalId && (
          <Field id={`${id}-saved`} label="Quanto já guardou (R$)" optional error={errors.saved}>
            <input
              {...a11y('saved')}
              inputMode="decimal"
              value={draft.saved}
              onChange={(e) => set('saved')(e.target.value)}
              maxLength={16}
              placeholder="0,00"
              className={field}
            />
          </Field>
        )}

        {serverError && (
          <p role="alert" className="text-sm text-plum">
            {serverError}
          </p>
        )}

        {confirmingDelete ? (
          <div
            role="group"
            aria-label="Confirmar exclusão"
            className="flex flex-col gap-3 rounded-xl border border-rose-dust/60 bg-rose-dust/10 p-3"
          >
            <p className="text-sm">Excluir {item?.name} da wishlist?</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="min-h-11 rounded-xl px-4 text-sm"
              >
                Manter
              </button>
              <button
                type="button"
                onClick={onDelete}
                disabled={remove.isPending}
                className="min-h-11 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
              >
                {remove.isPending ? 'Excluindo…' : 'Excluir'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {item ? (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-plum hover:bg-rose-dust/15"
              >
                <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
                Excluir
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm">
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
              >
                {saving ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </div>
        )}
      </form>
    </Dialog>
  )
}
