import { useState } from 'react'
import { todayISO } from '../../lib/dates'
import { useToast } from '../../ui/useToast'
import { useUpdateBook } from './hooks'
import type { BookWithLogs } from './library'
import { FinishForm, LogForm } from './ReadingForms'

const primary =
  'min-h-11 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60'
const secondary = 'min-h-11 rounded-xl border border-line px-4 text-sm hover:border-soft-lilac'

/** O próximo passo do livro: começar, registrar a leitura ou terminar. */
export function BookActions({ book }: { book: BookWithLogs }) {
  const [open, setOpen] = useState<'log' | 'finish' | null>(null)
  const update = useUpdateBook()
  const toast = useToast()
  const close = () => setOpen(null)

  return (
    <div className="flex flex-wrap gap-2">
      {book.status === 'quero_ler' ? (
        <button
          type="button"
          disabled={update.isPending}
          onClick={() =>
            update.mutate(
              { id: book.id, changes: { status: 'lendo', started_on: todayISO() } },
              {
                onSuccess: () => toast.show('Boa leitura!'),
                onError: () => toast.show('Não deu para salvar agora. Tente de novo.'),
              },
            )
          }
          className={primary}
        >
          Começar a ler
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen('log')}
          className={book.status === 'lendo' ? primary : secondary}
        >
          {book.status === 'lendo' ? 'Registrar leitura' : 'Anotar'}
        </button>
      )}
      {book.status === 'lendo' && (
        <button type="button" onClick={() => setOpen('finish')} className={secondary}>
          Terminei
        </button>
      )}
      {open === 'log' && (
        <LogForm book={book} onClose={close} onReachedEnd={() => setOpen('finish')} />
      )}
      {open === 'finish' && <FinishForm book={book} onClose={close} />}
    </div>
  )
}
