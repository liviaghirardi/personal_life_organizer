import { Trash2 } from 'lucide-react'
import { type FormEvent, type ReactNode, useId, useState } from 'react'
import { useNavigate } from 'react-router'
import type { Contest } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import {
  type ContestDraft as Draft,
  type ContestErrors as Errors,
  validateContest,
} from './contest'
import { useCreateContest, useDeleteContest, useUpdateContest } from './hooks'

function toDraft(c?: Contest): Draft {
  return {
    name: c?.name ?? '',
    organization: c?.organization ?? '',
    role: c?.role ?? '',
    board: c?.board ?? '',
    exam_date: c?.exam_date ?? '',
    notice_url: c?.notice_url ?? '',
    notes: c?.notes ?? '',
  }
}

const clean = (v: string) => v.trim() || null

const field = 'min-h-11 w-full rounded-xl border border-line bg-white px-3'

function Field({
  id,
  label,
  error,
  optional,
  children,
}: {
  id: string
  label: string
  error?: string
  optional?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm text-muted">
        {label} {optional && <span className="text-muted/80">(opcional)</span>}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm text-plum">
          {error}
        </p>
      )}
    </div>
  )
}

/** Criar ou editar um concurso. */
export function ContestForm({ contest, onClose }: { contest?: Contest; onClose: () => void }) {
  const id = useId()
  const [draft, setDraft] = useState(() => toDraft(contest))
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateContest()
  const update = useUpdateContest()
  const remove = useDeleteContest()
  const toast = useToast()
  const navigate = useNavigate()
  const saving = create.isPending || update.isPending

  const set = (key: keyof Draft) => (value: string) => setDraft((d) => ({ ...d, [key]: value }))
  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found = validateContest(draft)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const values = {
      name: draft.name.trim(),
      organization: clean(draft.organization),
      role: clean(draft.role),
      board: clean(draft.board),
      exam_date: draft.exam_date || null,
      notice_url: clean(draft.notice_url),
      notes: clean(draft.notes),
    }
    try {
      if (contest) {
        await update.mutateAsync({ id: contest.id, changes: values })
        toast.show('Concurso atualizado.')
        onClose()
      } else {
        const created = await create.mutateAsync(values)
        toast.show('Concurso criado. Agora é só montar o edital.')
        onClose()
        navigate(`/estudos/concursos/${created.id}`)
      }
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  async function onDelete() {
    if (!contest) return
    try {
      await remove.mutateAsync(contest.id)
      toast.show('Concurso excluído.')
      onClose()
      navigate('/estudos?aba=concursos')
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={contest ? 'Editar concurso' : 'Novo concurso'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field id={`${id}-name`} label="Nome" error={errors.name}>
          <input
            {...a11y('name')}
            data-autofocus
            value={draft.name}
            onChange={(e) => set('name')(e.target.value)}
            maxLength={200}
            placeholder="Ex.: Prefeitura de Itu 2027"
            className={field}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={`${id}-organization`} label="Órgão" optional>
            <input
              id={`${id}-organization`}
              value={draft.organization}
              onChange={(e) => set('organization')(e.target.value)}
              maxLength={200}
              className={field}
            />
          </Field>
          <Field id={`${id}-role`} label="Cargo" optional>
            <input
              id={`${id}-role`}
              value={draft.role}
              onChange={(e) => set('role')(e.target.value)}
              maxLength={200}
              className={field}
            />
          </Field>
          <Field id={`${id}-board`} label="Banca" optional>
            <input
              id={`${id}-board`}
              value={draft.board}
              onChange={(e) => set('board')(e.target.value)}
              maxLength={100}
              className={field}
            />
          </Field>
          <Field id={`${id}-exam_date`} label="Data da prova" optional>
            <input
              id={`${id}-exam_date`}
              type="date"
              value={draft.exam_date}
              onChange={(e) => set('exam_date')(e.target.value)}
              className={field}
            />
          </Field>
        </div>
        <Field id={`${id}-notice_url`} label="Link do edital" error={errors.notice_url} optional>
          <input
            {...a11y('notice_url')}
            type="url"
            inputMode="url"
            value={draft.notice_url}
            onChange={(e) => set('notice_url')(e.target.value)}
            maxLength={2000}
            placeholder="https://"
            className={field}
          />
        </Field>
        <Field id={`${id}-notes`} label="Anotações" optional>
          <textarea
            id={`${id}-notes`}
            value={draft.notes}
            onChange={(e) => set('notes')(e.target.value)}
            rows={3}
            maxLength={20000}
            className="w-full rounded-xl border border-line bg-white px-3 py-2"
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
              Excluir o concurso com todas as matérias, tópicos, revisões e questões?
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
                className="min-h-11 rounded-xl bg-plum px-4 text-sm font-medium text-white hover:bg-deep-aubergine disabled:opacity-60"
              >
                {remove.isPending ? 'Excluindo…' : 'Excluir'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {contest ? (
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
                className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-white hover:bg-deep-aubergine disabled:opacity-60"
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
