import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { SkincareProduct } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { fullDate } from './doctors'
import {
  useCreateSkincareProduct,
  useDeleteSkincareProduct,
  useUpdateSkincareProduct,
} from './hooks'
import { effectiveExpiry } from './skincare'

type Draft = {
  name: string
  brand: string
  openedOn: string
  pao: string
  expiresOn: string
  runningLow: boolean
  notes: string
}
type Errors = Partial<Record<'name' | 'openedOn' | 'pao', string>>

/** Criar ou editar um produto; "Acabou" tira dos produtos em uso. */
export function ProductForm({
  product,
  today,
  onClose,
}: {
  product?: SkincareProduct
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<Draft>(() => ({
    name: product?.name ?? '',
    brand: product?.brand ?? '',
    openedOn: product?.opened_on ?? '',
    pao: product?.pao_months ? String(product.pao_months) : '',
    expiresOn: product?.expires_on ?? '',
    runningLow: product?.running_low ?? false,
    notes: product?.notes ?? '',
  }))
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateSkincareProduct()
  const update = useUpdateSkincareProduct()
  const remove = useDeleteSkincareProduct()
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

  const pao = draft.pao.trim()
  const paoValid = !pao || (/^\d{1,2}$/.test(pao) && Number(pao) >= 1 && Number(pao) <= 60)
  const preview = effectiveExpiry({
    opened_on: draft.openedOn || null,
    pao_months: pao && paoValid ? Number(pao) : null,
    expires_on: draft.expiresOn || null,
  })

  async function save(extra: { finished_on?: ISODate } = {}) {
    const found: Errors = {}
    if (!draft.name.trim()) found.name = 'Qual é o produto?'
    if (draft.openedOn && draft.openedOn > today)
      found.openedOn = 'A abertura não pode ser no futuro.'
    if (!paoValid) found.pao = 'Use de 1 a 60 meses.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const values = {
      name: draft.name.trim(),
      brand: draft.brand.trim() || null,
      opened_on: draft.openedOn || null,
      pao_months: pao ? Number(pao) : null,
      expires_on: draft.expiresOn || null,
      running_low: draft.runningLow,
      notes: draft.notes.trim() || null,
      ...extra,
    }
    try {
      if (product) {
        await update.mutateAsync({ id: product.id, changes: values })
        toast.show(extra.finished_on ? 'Produto marcado como acabado.' : 'Produto atualizado.')
      } else {
        await create.mutateAsync(values)
        toast.show('Produto adicionado.')
      }
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void save()
  }

  async function onDelete() {
    if (!product) return
    try {
      await remove.mutateAsync(product.id)
      toast.show('Produto excluído.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={product ? 'Editar produto' : 'Novo produto'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-name`} label="Produto" error={errors.name}>
            <input
              {...a11y('name')}
              data-autofocus
              value={draft.name}
              onChange={(e) => set('name')(e.target.value)}
              maxLength={120}
              placeholder="Ex.: Protetor solar"
              className={field}
            />
          </Field>
          <Field id={`${id}-brand`} label="Marca" optional>
            <input
              id={`${id}-brand`}
              value={draft.brand}
              onChange={(e) => set('brand')(e.target.value)}
              maxLength={80}
              className={field}
            />
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field id={`${id}-openedOn`} label="Aberto em" optional error={errors.openedOn}>
            <input
              {...a11y('openedOn')}
              type="date"
              max={today}
              value={draft.openedOn}
              onChange={(e) => set('openedOn')(e.target.value)}
              className={field}
            />
          </Field>
          <Field id={`${id}-pao`} label="Usar em até (meses)" optional error={errors.pao}>
            <input
              {...a11y('pao')}
              inputMode="numeric"
              value={draft.pao}
              onChange={(e) => set('pao')(e.target.value)}
              maxLength={2}
              placeholder="Ex.: 12"
              className={field}
            />
          </Field>
          <Field id={`${id}-expiresOn`} label="Validade" optional>
            <input
              id={`${id}-expiresOn`}
              type="date"
              value={draft.expiresOn}
              onChange={(e) => set('expiresOn')(e.target.value)}
              className={field}
            />
          </Field>
        </div>
        <p className="-mt-2 text-sm text-muted" aria-live="polite">
          {preview
            ? `Vale até ${fullDate(preview)}: a data que chegar primeiro entre a validade e a abertura + o prazo do potinho ("12M").`
            : 'Com a validade ou a abertura + o prazo do potinho ("12M"), o LUNÉ avisa quando estiver vencendo.'}
        </p>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.runningLow}
            onChange={(e) => set('runningLow')(e.target.checked)}
            className="size-4 accent-plum"
          />
          Está acabando
        </label>
        <Field id={`${id}-notes`} label="Observações" optional>
          <textarea
            id={`${id}-notes`}
            value={draft.notes}
            onChange={(e) => set('notes')(e.target.value)}
            maxLength={1000}
            rows={2}
            className={`${field} py-2`}
          />
        </Field>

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
            <p className="text-sm">
              Excluir {product?.name}? Se ele só acabou, prefira "Acabou": ele sai da lista mas fica
              no histórico.
            </p>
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
            {product ? (
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-plum hover:bg-rose-dust/15"
                >
                  <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
                  Excluir
                </button>
                <button
                  type="button"
                  onClick={() => void save({ finished_on: today })}
                  disabled={saving}
                  className="min-h-11 rounded-xl px-3 text-sm text-plum hover:bg-porcelain disabled:opacity-60"
                >
                  Acabou
                </button>
              </div>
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
