import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { CareerFeedback } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { shortDate } from './feedbacks'
import { useCreateFeedback, useDeleteFeedback, useUpdateFeedback } from './hooks'

type Draft = { author: string; content: string; date: string }
type Errors = Partial<Record<keyof Draft, string>>

/** Registrar ou editar um feedback: quem deu, o que disse e quando (hoje, por padrão). */
export function FeedbackForm({
  feedback,
  authors,
  today,
  onClose,
}: {
  feedback?: CareerFeedback
  /** Autores já usados, para sugerir. */
  authors: string[]
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<Draft>(() => ({
    author: feedback?.author ?? '',
    content: feedback?.content ?? '',
    date: feedback?.received_on ?? today,
  }))
  const [changingDate, setChangingDate] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateFeedback()
  const update = useUpdateFeedback()
  const remove = useDeleteFeedback()
  const toast = useToast()
  const saving = create.isPending || update.isPending

  const set = (key: keyof Draft) => (value: string) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setErrors((e) => (key in e ? { ...e, [key]: undefined } : e))
  }
  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found: Errors = {}
    if (!draft.author.trim()) found.author = 'Quem deu o feedback?'
    if (!draft.content.trim()) found.content = 'Escreva o que foi dito.'
    if (!draft.date) found.date = 'Escolha a data.'
    else if (draft.date > today) found.date = 'Use hoje ou um dia que já passou.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      if (first === 'date') setChangingDate(true)
      requestAnimationFrame(() => document.getElementById(`${id}-${first}`)?.focus())
      return
    }
    setServerError(null)
    const values = {
      author: draft.author.trim(),
      content: draft.content.trim(),
      received_on: draft.date,
    }
    try {
      if (feedback) {
        await update.mutateAsync({ id: feedback.id, changes: values })
        toast.show('Feedback atualizado.')
      } else {
        await create.mutateAsync(values)
        toast.show('Feedback guardado.')
      }
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  async function onDelete() {
    if (!feedback) return
    try {
      await remove.mutateAsync(feedback.id)
      toast.show('Feedback excluído.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  const showDate = changingDate || draft.date !== today

  return (
    <Dialog title={feedback ? 'Editar feedback' : 'Registrar feedback'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field id={`${id}-author`} label="Quem deu" error={errors.author}>
          <input
            {...a11y('author')}
            data-autofocus
            list={`${id}-authors`}
            value={draft.author}
            onChange={(e) => set('author')(e.target.value)}
            maxLength={120}
            placeholder="Ex.: Gestora, colega, cliente"
            className={field}
          />
          <datalist id={`${id}-authors`}>
            {authors.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
        </Field>
        <Field id={`${id}-content`} label="O que foi dito" error={errors.content}>
          <textarea
            {...a11y('content')}
            value={draft.content}
            onChange={(e) => set('content')(e.target.value)}
            maxLength={5000}
            rows={5}
            className={`${field} py-2`}
          />
        </Field>
        {showDate ? (
          <Field id={`${id}-date`} label="Data" error={errors.date}>
            <input
              {...a11y('date')}
              type="date"
              max={today}
              value={draft.date}
              onChange={(e) => set('date')(e.target.value)}
              className={field}
            />
          </Field>
        ) : (
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            Data: hoje, {shortDate(today)}
            <button
              type="button"
              onClick={() => setChangingDate(true)}
              className="min-h-11 rounded-xl px-2 text-plum hover:bg-porcelain"
            >
              Foi em outro dia
            </button>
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
            className="flex flex-col gap-3 rounded-xl border border-rose-dust/60 bg-rose-dust/10 p-3"
          >
            <p className="text-sm">Excluir este feedback de {feedback?.author}?</p>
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
            {feedback ? (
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
