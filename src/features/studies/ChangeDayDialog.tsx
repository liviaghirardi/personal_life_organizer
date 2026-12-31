import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Field, Input } from '../../ui/Field'
import { useToast } from '../../ui/useToast'
import { useChangeStudyDay } from './hooks'
import { dayText } from './schedule'
import type { ScheduleRow } from './scheduleRows'

/** Marcar ou mudar o dia de um estudo ou de uma revisão. */
export function ChangeDayDialog({
  row,
  today,
  onClose,
}: {
  row: ScheduleRow
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  const [date, setDate] = useState(row.date && row.date > today ? row.date : today)
  const [error, setError] = useState<string | undefined>()
  const [serverError, setServerError] = useState<string | null>(null)
  const change = useChangeStudyDay()
  const toast = useToast()

  async function save(next: ISODate | null) {
    setServerError(null)
    try {
      await change.mutateAsync({ topicId: row.topicId, reviewItemId: row.reviewItemId, date: next })
      toast.show(next ? `Marcado para ${dayText(next)}.` : 'Tirado do cronograma.')
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!date) {
      setError('Escolha um dia.')
      document.getElementById(`${id}-date`)?.focus()
      return
    }
    void save(date)
  }

  return (
    <Dialog title={row.date ? 'Mudar o dia' : 'Marcar um dia'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <p className="text-sm">
          <span className="font-medium">{row.topic}</span>
          <span className="block text-muted">
            {row.subject} · {row.kind}
          </span>
        </p>
        <Field id={`${id}-date`} label="Dia" error={error}>
          <Input
            id={`${id}-date`}
            data-autofocus
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value)
              setError(undefined)
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-date-error` : undefined}
          />
        </Field>
        {serverError && (
          <p role="alert" className="text-sm text-plum">
            {serverError}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {row.date && !row.reviewItemId && (
            <Button
              onClick={() => void save(null)}
              disabled={change.isPending}
              variant="danger"
              size="sm"
              className="mr-auto"
            >
              Tirar do cronograma
            </Button>
          )}
          <Button onClick={onClose} variant="quiet">
            Cancelar
          </Button>
          <Button type="submit" disabled={change.isPending} size="lg">
            {change.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
