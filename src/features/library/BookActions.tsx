import { useState } from 'react'
import { todayISO } from '../../lib/dates'
import { Button } from '../../ui/Button'
import { useToast } from '../../ui/useToast'
import { useUpdateBook } from './hooks'
import type { BookWithLogs } from './library'
import { FinishForm, LogForm } from './ReadingForms'

/** O próximo passo do livro: começar, registrar a leitura ou terminar. */
export function BookActions({ book }: { book: BookWithLogs }) {
  const [open, setOpen] = useState<'log' | 'finish' | null>(null)
  const update = useUpdateBook()
  const toast = useToast()
  const close = () => setOpen(null)

  return (
    <div className="flex flex-wrap gap-2">
      {book.status === 'quero_ler' ? (
        <Button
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
        >
          Começar a ler
        </Button>
      ) : (
        <Button
          onClick={() => setOpen('log')}
          variant={book.status === 'lendo' ? 'primary' : 'secondary'}
        >
          {book.status === 'lendo' ? 'Registrar leitura' : 'Anotar'}
        </Button>
      )}
      {book.status === 'lendo' && (
        <Button onClick={() => setOpen('finish')} variant="secondary">
          Terminei
        </Button>
      )}
      {open === 'log' && (
        <LogForm book={book} onClose={close} onReachedEnd={() => setOpen('finish')} />
      )}
      {open === 'finish' && <FinishForm book={book} onClose={close} />}
    </div>
  )
}
