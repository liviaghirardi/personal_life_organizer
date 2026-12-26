import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { SelfReview } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { monthTitle } from './feedbacks'
import { useCreateSelfReview, useDeleteSelfReview, useUpdateSelfReview } from './hooks'
import { openMonths, previousGoal, REVIEW_FIELDS, suggestedMonth } from './selfReviews'

/** Fazer ou editar a autoavaliação de um mês, com os três campos do modelo. */
export function SelfReviewForm({
  review,
  reviews,
  today,
  onClose,
}: {
  review?: SelfReview
  /** Todas as autoavaliações, para saber os meses livres e a meta anterior. */
  reviews: SelfReview[]
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  // Fixos enquanto o diálogo está aberto: salvar recarrega a lista por trás.
  const [months] = useState(() => openMonths(reviews, today))
  const [month, setMonth] = useState(
    () => review?.month ?? suggestedMonth(months, today) ?? months[0] ?? '',
  )
  const [draft, setDraft] = useState(() => ({
    went_well: review?.went_well ?? '',
    to_improve: review?.to_improve ?? '',
    goal: review?.goal ?? '',
  }))
  const [error, setError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateSelfReview()
  const update = useUpdateSelfReview()
  const remove = useDeleteSelfReview()
  const toast = useToast()
  const saving = create.isPending || update.isPending
  const lastGoal = previousGoal(reviews, month)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const values = {
      went_well: draft.went_well.trim(),
      to_improve: draft.to_improve.trim(),
      goal: draft.goal.trim(),
    }
    if (!values.went_well && !values.to_improve && !values.goal) {
      setError('Escreva em pelo menos um dos campos.')
      document.getElementById(`${id}-went_well`)?.focus()
      return
    }
    setError(null)
    try {
      if (review) {
        await update.mutateAsync({ id: review.id, changes: values })
        toast.show('Autoavaliação atualizada.')
      } else {
        await create.mutateAsync({ month, ...values })
        toast.show('Autoavaliação guardada.')
      }
      onClose()
    } catch {
      setError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  async function onDelete() {
    if (!review) return
    try {
      await remove.mutateAsync(review.id)
      toast.show('Autoavaliação excluída.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog
      title={review ? `Autoavaliação de ${monthTitle(review.month)}` : 'Fazer autoavaliação'}
      onClose={onClose}
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {!review && (
          <Field id={`${id}-month`} label="Mês">
            <select
              id={`${id}-month`}
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className={field}
            >
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthTitle(m)}
                </option>
              ))}
            </select>
          </Field>
        )}
        {lastGoal && (
          <div className="rounded-xl bg-porcelain p-3 text-sm">
            <p className="text-muted">A meta que você se deu no mês anterior</p>
            <p className="mt-1 break-words whitespace-pre-line">{lastGoal}</p>
          </div>
        )}
        {REVIEW_FIELDS.map((f, i) => (
          <Field key={f.key} id={`${id}-${f.key}`} label={f.label}>
            <textarea
              id={`${id}-${f.key}`}
              data-autofocus={i === 0 ? true : undefined}
              value={draft[f.key]}
              onChange={(e) => {
                const { value } = e.target
                setDraft((d) => ({ ...d, [f.key]: value }))
                setError(null)
              }}
              maxLength={5000}
              rows={3}
              className={`${field} py-2`}
            />
          </Field>
        ))}

        {error && (
          <p role="alert" className="text-sm text-plum">
            {error}
          </p>
        )}

        {confirmingDelete ? (
          <div
            role="group"
            aria-label="Confirmar exclusão"
            className="flex flex-col gap-3 rounded-xl border border-rose-dust/60 bg-rose-dust/10 p-3"
          >
            <p className="text-sm">
              Excluir a autoavaliação de {review && monthTitle(review.month)}?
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
            {review ? (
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
