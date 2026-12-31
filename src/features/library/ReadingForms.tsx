import { type FormEvent, useId, useState } from 'react'
import { todayISO } from '../../lib/dates'
import { Dialog } from '../../ui/Dialog'
import { celebrate } from '../../ui/celebrate'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { FormActions, RatingField, ServerError } from './bits'
import { useCreateLog, useUpdateBook } from './hooks'
import { type BookWithLogs, defaultUnit, parseProgress } from './library'

const UNITS = [
  { id: 'page', label: 'Página' },
  { id: 'percent', label: 'Porcentagem' },
] as const

/** Até onde leu (página ou porcentagem), uma anotação, ou os dois. */
export function LogForm({
  book,
  onClose,
  onReachedEnd,
}: {
  book: BookWithLogs
  onClose: () => void
  /** Salvou a última página ou 100%. */
  onReachedEnd: () => void
}) {
  const id = useId()
  const [unit, setUnit] = useState(() => defaultUnit(book))
  const [progress, setProgress] = useState('')
  const [readOn, setReadOn] = useState(todayISO())
  const [note, setNote] = useState('')
  const [error, setError] = useState<string>()
  const [failed, setFailed] = useState(false)
  const create = useCreateLog()
  const toast = useToast()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const parsed = progress.trim() ? parseProgress(progress, unit, book.total_pages) : null
    const problem =
      parsed && 'error' in parsed
        ? parsed.error
        : !parsed && !note.trim()
          ? 'Conte até onde leu ou escreva uma anotação.'
          : undefined
    setError(problem)
    if (problem) {
      document.getElementById(`${id}-progress`)?.focus()
      return
    }
    const value = parsed && 'value' in parsed ? parsed.value : null
    setFailed(false)
    try {
      await create.mutateAsync({
        book_id: book.id,
        read_on: readOn || todayISO(),
        page: unit === 'page' ? value : null,
        percent: unit === 'percent' ? value : null,
        note: note.trim() || null,
      })
    } catch {
      setFailed(true)
      return
    }
    toast.show('Leitura registrada.')
    const end = unit === 'page' ? book.total_pages : 100
    if (value !== null && value === end && book.status === 'lendo') onReachedEnd()
    else onClose()
  }

  return (
    <Dialog title="Registrar leitura" onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <fieldset>
          <legend className="mb-1.5 text-sm text-muted">Acompanhar por</legend>
          <div className="flex gap-2">
            {UNITS.map((u) => (
              <label key={u.id} className="cursor-pointer">
                <input
                  type="radio"
                  name={`${id}-unit`}
                  checked={unit === u.id}
                  onChange={() => setUnit(u.id)}
                  className="peer sr-only"
                />
                <span className="flex min-h-11 items-center rounded-xl border border-line px-4 text-sm peer-checked:border-plum peer-checked:bg-lavender-mist peer-checked:font-medium peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-plum">
                  {u.label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            id={`${id}-progress`}
            label={unit === 'page' ? 'Parei na página' : 'Li até (%)'}
            error={error}
          >
            <input
              id={`${id}-progress`}
              data-autofocus
              inputMode={unit === 'page' ? 'numeric' : 'decimal'}
              value={progress}
              onChange={(e) => setProgress(e.target.value)}
              maxLength={7}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-progress-error` : undefined}
              className={field}
            />
          </Field>
          <Field id={`${id}-date`} label="Dia">
            <input
              id={`${id}-date`}
              type="date"
              value={readOn}
              onChange={(e) => setReadOn(e.target.value)}
              className={field}
            />
          </Field>
        </div>
        <Field id={`${id}-note`} label="Anotação" optional>
          <textarea
            id={`${id}-note`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={5000}
            placeholder="Um trecho, uma ideia…"
            className="w-full rounded-xl border border-line bg-surface px-3 py-2"
          />
        </Field>
        <ServerError show={failed} />
        <FormActions saving={create.isPending} onClose={onClose} />
      </form>
    </Dialog>
  )
}

/** Terminou: vai para os lidos, com o dia e a nota. */
export function FinishForm({ book, onClose }: { book: BookWithLogs; onClose: () => void }) {
  const id = useId()
  const [finished, setFinished] = useState(todayISO())
  const [rating, setRating] = useState<number | null>(book.rating)
  const [error, setError] = useState<string>()
  const [failed, setFailed] = useState(false)
  const update = useUpdateBook()
  const toast = useToast()

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const button = e.currentTarget.querySelector('[type="submit"]')
    const problem = !finished
      ? 'Em que dia você terminou?'
      : book.started_on && finished < book.started_on
        ? 'O término fica antes do começo. Confira a data.'
        : undefined
    setError(problem)
    if (problem) {
      document.getElementById(`${id}-date`)?.focus()
      return
    }
    setFailed(false)
    try {
      await update.mutateAsync({
        id: book.id,
        changes: { status: 'lido', finished_on: finished, rating },
      })
      if (button) celebrate(button)
      toast.show('Livro lido. Mais uma estrela no seu mural!')
      onClose()
    } catch {
      setFailed(true)
    }
  }

  return (
    <Dialog title={`Terminei ${book.title}`} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field id={`${id}-date`} label="Terminei em" error={error}>
          <input
            id={`${id}-date`}
            data-autofocus
            type="date"
            value={finished}
            onChange={(e) => setFinished(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-date-error` : undefined}
            className={field}
          />
        </Field>
        <RatingField value={rating} onChange={setRating} />
        <ServerError show={failed} />
        <FormActions saving={update.isPending} onClose={onClose} />
      </form>
    </Dialog>
  )
}
