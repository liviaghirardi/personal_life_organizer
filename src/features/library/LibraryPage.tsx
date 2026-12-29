import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { todayISO } from '../../lib/dates'
import type { BookStatus } from '../../lib/db'
import { BookCover, Rating } from './bits'
import { BookActions } from './BookActions'
import { BookForm } from './BookForm'
import { GoalCard } from './GoalCard'
import { useBooks } from './hooks'
import { type BookWithLogs, finishedIn, shelf } from './library'
import { ReadingBar } from './ReadingBar'

const card = 'rounded-card border border-line bg-surface p-5'

/** Biblioteca: leitura atual, meta do ano e as estantes. */
export function LibraryPage() {
  const books = useBooks()
  const [adding, setAdding] = useState<BookStatus | null>(null)
  const list = books.data ?? []
  const year = Number(todayISO().slice(0, 4))
  const reading = shelf(list, 'lendo')

  return (
    <section aria-labelledby="biblioteca-titulo" className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Biblioteca</p>
          <h1
            id="biblioteca-titulo"
            className="mt-1 font-display text-2xl leading-tight font-semibold md:text-3xl"
          >
            Suas leituras
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setAdding('quero_ler')}
          className="flex min-h-11 items-center gap-2 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine"
        >
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          Adicionar livro
        </button>
      </header>

      {books.isError ? (
        <div className={card}>
          <p>Não deu para carregar seus livros agora.</p>
          <button
            type="button"
            onClick={() => void books.refetch()}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 text-sm hover:border-soft-lilac"
          >
            Tentar de novo
          </button>
        </div>
      ) : books.isPending ? (
        <p className="text-muted">Carregando…</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.6fr_1fr] lg:items-start">
            <section aria-labelledby="lendo-titulo" className="flex flex-col gap-3">
              <h2 id="lendo-titulo" className="font-display text-base font-semibold">
                Lendo agora
              </h2>
              {reading.length === 0 ? (
                <p className={`${card} text-sm text-muted`}>
                  Nenhuma leitura em andamento. Quando quiser, escolha um livro e comece.
                </p>
              ) : (
                reading.map((b) => <ReadingCard key={b.id} book={b} />)
              )}
            </section>
            <GoalCard year={year} done={finishedIn(list, year).length} />
          </div>
          <Shelf
            id="lidos"
            title="Lidos"
            books={shelf(list, 'lido')}
            empty="Os livros que você terminar ficam aqui."
          />
          <Shelf
            id="quero-ler"
            title="Quero ler"
            books={shelf(list, 'quero_ler')}
            empty="Guarde aqui os livros que chamaram sua atenção."
          />
        </>
      )}

      {adding && <BookForm status={adding} onClose={() => setAdding(null)} />}
    </section>
  )
}

function ReadingCard({ book: b }: { book: BookWithLogs }) {
  const details = [b.author, b.total_pages && `${b.total_pages} páginas`].filter(Boolean)
  return (
    <article aria-labelledby={`livro-${b.id}`} className={`${card} flex gap-4 sm:gap-6`}>
      <BookCover book={b} className="h-36 w-24 sm:h-44 sm:w-30" />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div>
          <h3
            id={`livro-${b.id}`}
            className="font-display text-lg leading-tight font-semibold break-words"
          >
            <Link to={`/biblioteca/${b.id}`} className="hover:text-plum">
              {b.title}
            </Link>
          </h3>
          {details.length > 0 && (
            <p className="text-sm break-words text-muted">{details.join(' · ')}</p>
          )}
        </div>
        <ReadingBar book={b} />
        <BookActions book={b} />
      </div>
    </article>
  )
}

function Shelf({
  id,
  title,
  books,
  empty,
}: {
  id: string
  title: string
  books: BookWithLogs[]
  empty: string
}) {
  return (
    <section aria-labelledby={`estante-${id}`} className={card}>
      <h2 id={`estante-${id}`} className="font-display text-base font-semibold">
        {title} <span className="text-sm font-normal text-muted">({books.length})</span>
      </h2>
      {books.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{empty}</p>
      ) : (
        <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-4">
          {books.map((b) => (
            <li key={b.id}>
              <Link to={`/biblioteca/${b.id}`} className="group flex flex-col gap-1">
                <BookCover book={b} className="mb-1 aspect-[2/3] w-full" />
                <span className="text-[13px] leading-snug font-medium break-words group-hover:text-plum">
                  {b.title}
                </span>
                {b.author && <span className="text-xs break-words text-muted">{b.author}</span>}
                {b.rating && <Rating value={b.rating} />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
