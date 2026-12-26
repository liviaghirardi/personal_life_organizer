import { Archive, Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { Item } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { useCreateItem, useDeleteItem, useUpdateItem } from './hooks'
import {
  draftFromItem,
  draftToItemFields,
  emptyDraft,
  fieldId,
  type ItemDraft,
  type ItemDraftErrors,
  validateItemDraft,
} from './itemDraft'
import { ItemFields } from './ItemFields'

type ItemEditorProps = {
  /** Item salvo para editar; sem ele, cria um novo. */
  item?: Item
  /** Valores iniciais de um item novo (ex.: área do módulo, dia escolhido na agenda). */
  defaults?: Partial<ItemDraft>
  onClose: () => void
}

/** Formulário completo de um item, numa janela: criar, editar e excluir. */
export function ItemEditor({ item, defaults, onClose }: ItemEditorProps) {
  const id = useId()
  const [draft, setDraft] = useState<ItemDraft>(() =>
    item ? draftFromItem(item) : emptyDraft(defaults),
  )
  const [errors, setErrors] = useState<ItemDraftErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateItem()
  const update = useUpdateItem()
  const remove = useDeleteItem()
  const toast = useToast()
  const saving = create.isPending || update.isPending
  const recurring = Boolean(item?.rrule)
  const isHabit = item?.kind === 'habito'

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found = validateItemDraft(draft)
    setErrors(found)
    const first = Object.keys(found)[0] as keyof ItemDraftErrors | undefined
    if (first) {
      document.getElementById(fieldId(id, first))?.focus()
      return
    }
    setServerError(null)
    const fields = draftToItemFields(draft)
    try {
      if (item) {
        await update.mutateAsync({ id: item.id, changes: fields })
        toast.show('Item atualizado.')
      } else {
        await create.mutateAsync(fields)
        toast.show('Item criado.')
      }
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  async function onArchive() {
    if (!item) return
    setServerError(null)
    try {
      await update.mutateAsync({ id: item.id, changes: { archived_at: new Date().toISOString() } })
      toast.show('Hábito arquivado. O histórico continua guardado.')
      onClose()
    } catch {
      setServerError('Não deu para arquivar agora. Confira sua conexão e tente de novo.')
    }
  }

  async function onDelete() {
    if (!item) return
    setServerError(null)
    try {
      await remove.mutateAsync(item.id)
      toast.show('Item excluído.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={item ? 'Editar item' : 'Novo item'} onClose={onClose} size="lg">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <ItemFields
          id={id}
          full
          draft={draft}
          errors={errors}
          onChange={(key, value) => setDraft((d) => ({ ...d, [key]: value }))}
        />

        {recurring && (
          <p className="rounded-xl bg-lavender-mist/60 px-3 py-2 text-sm text-muted">
            Mudanças valem para todas as repetições.
          </p>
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
            className="flex flex-col gap-3 rounded-xl border border-rose-dust/60 bg-rose-dust/10 p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-sm">
              {isHabit
                ? 'Excluir este hábito e todo o histórico? Para só pausar, use Arquivar.'
                : recurring
                  ? 'Excluir este item e todas as repetições?'
                  : 'Excluir este item?'}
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
            {item ? (
              <div className="flex gap-1">
                {isHabit && (
                  <button
                    type="button"
                    onClick={onArchive}
                    disabled={update.isPending}
                    className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-plum hover:bg-lavender-mist disabled:opacity-60"
                  >
                    <Archive size={16} strokeWidth={1.6} aria-hidden="true" />
                    Arquivar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-plum hover:bg-rose-dust/15"
                >
                  <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
                  Excluir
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
