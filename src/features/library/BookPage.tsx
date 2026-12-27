import { ChevronLeft, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { ReadingLog } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { shortDate } from '../career/feedbacks'
import { BookCover, Rating } from './bits'
import { BookActions } from './BookActions'
import { BookForm } from './BookForm'
import { useBooks, useDeleteBook, useDeleteLog } from './hooks'
import { type BookWithLogs, newestLogs, STATUS_LABELS } from './library'
import { ReadingBar } from './ReadingBar'

const card = 'rounded-card border border-line bg-surface p-5'

/** Um livro com o progresso, a nota e as anotações. */
export function BookPage() {
  const { id } = useParams()
  const books = useBooks()
  const book = books.data?.find((b) => b.id === id)

  return (
    <section aria-labelledby="livro-titulo">
      <Link
        to="/biblioteca"
        className="inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-plum"
      >
        <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />
        Biblioteca
      </Link>
      {book ? (
        <BookView book={book} />
      ) : books.isError ? (
        <div className={`${card} mt-2`}>
          <h1 id="livro-titulo" className="text-base">
            Não deu para carregar o livro agora.
          </h1>
          <button
            type="button"
            onClick={() => void books.refetch()}
            className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </div>
      ) : books.isPending ? (
        <p id="livro-titulo" role="status" className="text-muted">
          Carregando o livro…
        </p>
      ) : (
        <>
          <h1 id="livro-titulo" className="mt-2 font-display text-2xl font-semibold">
            Livro não encontrado
          </h1>
          <p className="mt-2 text-muted">Ele pode ter sido excluído.</p>
        </>
      )}
    </section>
  )
}

function BookView({ book: b }: { book: BookWithLogs }) {
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null)
  const logs = newestLogs(b.reading_logs)
  const dates = [
    b.started_on && `Começou em ${shortDate(b.started_on)}`,
    b.finished_on && `Terminou em ${shortDate(b.finished_on)}`,
  ].filter(Boolean)

  return (
    <div className="mt-1 flex flex-col gap-5">
      <div className="flex flex-col gap-5 sm:flex-row">
        <BookCover book={b} className="h-48 w-32" />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div>
            <p className="text-sm text-muted">{STATUS_LABELS[b.status]}</p>
            <h1
              id="livro-titulo"
              className="font-display text-2xl leading-tight font-semibold break-words md:text-3xl"
            >
              {b.title}
            </h1>
            <p className="text-sm break-words text-muted">
              {[b.author, b.total_pages && `${b.total_pages} páginas`].filter(Boolean).join(' · ')}
            </p>
            {dates.length > 0 && <p className="text-sm text-muted">{dates.join(' · ')}</p>}
          </div>
          {b.rating && <Rating value={b.rating} />}
          {b.status === 'lendo' && <ReadingBar book={b} />}
          <div className="flex flex-wrap gap-2">
            <BookActions book={b} />
            <button
              type="button"
              onClick={() => setOpen('edit')}
              className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm hover:border-soft-lilac"
            >
              <Pencil size={15} strokeWidth={1.6} aria-hidden="true" />
              Editar
            </button>
            <button
              type="button"
              onClick={() => setOpen('delete')}
              aria-label="Excluir livro"
              className="flex size-11 items-center justify-center rounded-xl text-plum hover:bg-rose-dust/15"
            >
              <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {b.notes && (
        <section aria-labelledby="sobre-titulo" className={card}>
          <h2 id="sobre-titulo" className="font-display text-base font-semibold">
            Sobre o livro
          </h2>
          <p className="mt-2 break-words whitespace-pre-line">{b.notes}</p>
        </section>
      )}

      <section aria-labelledby="leituras-titulo" className={card}>
        <h2 id="leituras-titulo" className="font-display text-base font-semibold">
          Leituras e anotações
        </h2>
        {logs.length === 0 ? (
          <p className="mt-2 text-sm text-muted">
            O que você registrar durante a leitura aparece aqui.
          </p>
        ) : (
          <ul className="mt-2">
            {logs.map((l) => (
              <LogRow key={l.id} log={l} />
            ))}
          </ul>
        )}
      </section>

      {open === 'edit' && <BookForm book={b} onClose={() => setOpen(null)} />}
      {open === 'delete' && <DeleteBook book={b} onClose={() => setOpen(null)} />}
    </div>
  )
}

function LogRow({ log: l }: { log: ReadingLog }) {
  const [confirming, setConfirming] = useState(false)
  const remove = useDeleteLog()
  const toast = useToast()
  const where =
    l.page !== null
      ? `Página ${l.page}`
      : l.percent !== null
        ? `${String(l.percent).replace('.', ',')}%`
        : null

  return (
    <li className="flex items-start gap-2 border-b border-line-soft py-2 last:border-b-0">
      <div className="min-w-0 flex-1 py-1.5">
        <p className="text-sm text-muted">
          {[shortDate(l.read_on), where].filter(Boolean).join(' · ')}
        </p>
        {l.note && <p className="mt-1 break-words whitespace-pre-line">{l.note}</p>}
      </div>
      {confirming ? (
        <div role="group" aria-label="Confirmar exclusão" className="flex shrink-0">
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="min-h-11 rounded-xl px-3 text-sm"
          >
            Manter
          </button>
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(l.id, {
                onError: () => toast.show('Não deu para excluir agora. Tente de novo.'),
              })
            }
            className="min-h-11 rounded-xl px-3 text-sm font-medium text-plum disabled:opacity-60"
          >
            Excluir
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          aria-label={`Excluir registro de ${shortDate(l.read_on)}`}
          className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
        >
          <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
        </button>
      )}
    </li>
  )
}

function DeleteBook({ book, onClose }: { book: BookWithLogs; onClose: () => void }) {
  const [failed, setFailed] = useState(false)
  const remove = useDeleteBook()
  const toast = useToast()
  const navigate = useNavigate()

  async function onDelete() {
    setFailed(false)
    try {
      await remove.mutateAsync(book.id)
      toast.show('Livro excluído.')
      void navigate('/biblioteca', { replace: true })
    } catch {
      setFailed(true)
    }
  }

  return (
    <Dialog title="Excluir livro" onClose={onClose}>
      <p>Excluir {book.title}? As leituras e anotações dele vão junto.</p>
      {failed && (
        <p role="alert" className="mt-3 text-sm text-plum">
          Não deu para excluir agora. Confira sua conexão e tente de novo.
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          data-autofocus
          onClick={onClose}
          className="min-h-11 rounded-xl px-4 text-sm"
        >
          Manter
        </button>
        <button
          type="button"
          onClick={() => void onDelete()}
          disabled={remove.isPending}
          className="min-h-11 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
        >
          {remove.isPending ? 'Excluindo…' : 'Excluir'}
        </button>
      </div>
    </Dialog>
  )
}
