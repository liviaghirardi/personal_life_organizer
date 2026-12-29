import { Check } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import { todayISO } from '../../lib/dates'
import type { Book, BookStatus } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { COURSE_COLORS } from '../studies/courses'
import { Field, field } from '../studies/Field'
import { FormActions, RatingField, ServerError } from './bits'
import { useCreateBook, useUpdateBook } from './hooks'
import { parseCount, STATUS_LABELS } from './library'

type Errors = Partial<Record<'title' | 'pages' | 'finished', string>>

/** Adicionar ou editar um livro. */
export function BookForm({
  book,
  status: initialStatus = 'quero_ler',
  onClose,
}: {
  book?: Book
  status?: BookStatus
  onClose: () => void
}) {
  const id = useId()
  const [title, setTitle] = useState(book?.title ?? '')
  const [author, setAuthor] = useState(book?.author ?? '')
  const [pages, setPages] = useState(book?.total_pages?.toString() ?? '')
  const [status, setStatus] = useState<BookStatus>(book?.status ?? initialStatus)
  const [started, setStarted] = useState(book?.started_on ?? '')
  const [finished, setFinished] = useState(book?.finished_on ?? '')
  const [rating, setRating] = useState<number | null>(book?.rating ?? null)
  const [color, setColor] = useState((book?.color ?? COURSE_COLORS[3].value).toUpperCase())
  const [notes, setNotes] = useState(book?.notes ?? '')
  const [errors, setErrors] = useState<Errors>({})
  const [failed, setFailed] = useState(false)
  const create = useCreateBook()
  const update = useUpdateBook()
  const toast = useToast()

  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  function changeStatus(next: BookStatus) {
    setStatus(next)
    if (next === 'lendo' && !started) setStarted(todayISO())
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const total = pages.trim() ? parseCount(pages, 100_000) : null
    const startedOn = status === 'quero_ler' ? null : started || null
    const finishedOn = status === 'lido' ? finished || null : null
    const found: Errors = {}
    if (!title.trim()) found.title = 'Qual é o livro?'
    if (pages.trim() && !total) found.pages = 'Use só números, como 256.'
    if (startedOn && finishedOn && finishedOn < startedOn)
      found.finished = 'O término fica antes do começo. Confira as datas.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setFailed(false)
    const values = {
      title: title.trim(),
      author: author.trim() || null,
      total_pages: total,
      status,
      started_on: startedOn,
      finished_on: finishedOn,
      rating: status === 'lido' ? rating : null,
      color,
      notes: notes.trim() || null,
    }
    try {
      if (book) await update.mutateAsync({ id: book.id, changes: values })
      else await create.mutateAsync(values)
      toast.show(book ? 'Livro atualizado.' : 'Livro na estante.')
      onClose()
    } catch {
      setFailed(true)
    }
  }

  return (
    <Dialog title={book ? 'Editar livro' : 'Adicionar livro'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field id={`${id}-title`} label="Título" error={errors.title}>
          <input
            {...a11y('title')}
            data-autofocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={300}
            className={field}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-author`} label="Autoria" optional>
            <input
              id={`${id}-author`}
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              maxLength={200}
              className={field}
            />
          </Field>
          <Field id={`${id}-pages`} label="Páginas" optional error={errors.pages}>
            <input
              {...a11y('pages')}
              inputMode="numeric"
              value={pages}
              onChange={(e) => setPages(e.target.value)}
              maxLength={6}
              className={field}
            />
          </Field>
        </div>
        <Field id={`${id}-status`} label="Estante">
          <select
            id={`${id}-status`}
            value={status}
            onChange={(e) => changeStatus(e.target.value as BookStatus)}
            className={field}
          >
            {(Object.keys(STATUS_LABELS) as BookStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
        {status !== 'quero_ler' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id={`${id}-started`} label="Comecei em" optional>
              <input
                id={`${id}-started`}
                type="date"
                value={started}
                onChange={(e) => setStarted(e.target.value)}
                className={field}
              />
            </Field>
            {status === 'lido' && (
              <Field id={`${id}-finished`} label="Terminei em" optional error={errors.finished}>
                <input
                  {...a11y('finished')}
                  type="date"
                  value={finished}
                  onChange={(e) => setFinished(e.target.value)}
                  className={field}
                />
              </Field>
            )}
          </div>
        )}
        {status === 'lido' && (
          <>
            <p className="-mt-2 text-sm text-muted">Com o dia do término, conta na meta do ano.</p>
            <RatingField value={rating} onChange={setRating} />
          </>
        )}
        <fieldset>
          <legend className="mb-1.5 text-sm text-muted">Cor da capa</legend>
          <div className="flex flex-wrap gap-2">
            {COURSE_COLORS.map((c) => (
              <label key={c.value} className="cursor-pointer">
                <input
                  type="radio"
                  name={`${id}-color`}
                  checked={color === c.value}
                  onChange={() => setColor(c.value)}
                  className="peer sr-only"
                />
                <span
                  className="flex size-10 items-center justify-center rounded-xl border border-line text-[#674b78] peer-checked:ring-2 peer-checked:ring-plum peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-plum"
                  style={{ backgroundColor: c.value }}
                >
                  {color === c.value && <Check size={16} strokeWidth={2.2} aria-hidden="true" />}
                </span>
                <span className="sr-only">{c.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Field id={`${id}-notes`} label="Sobre o livro" optional>
          <textarea
            id={`${id}-notes`}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            maxLength={20000}
            placeholder="Quem indicou, o que ficou da leitura…"
            className="w-full rounded-xl border border-line bg-surface px-3 py-2"
          />
        </Field>
        <ServerError show={failed} />
        <FormActions saving={create.isPending || update.isPending} onClose={onClose} />
      </form>
    </Dialog>
  )
}
