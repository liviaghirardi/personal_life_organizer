import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { Appointment, Doctor } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { useCreateAppointment, useDeleteAppointment, useUpdateAppointment } from './hooks'

type Errors = Partial<Record<'date' | 'time', string>>

/** Registrar uma consulta (feita ou marcada) ou editar uma já registrada. */
export function AppointmentForm({
  doctor,
  appointment,
  today,
  onClose,
}: {
  doctor: Doctor
  appointment?: Appointment
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  const [date, setDate] = useState<string>(appointment?.on_date ?? today)
  const [time, setTime] = useState(appointment?.at_time?.slice(0, 5) ?? '')
  const [notes, setNotes] = useState(appointment?.notes ?? '')
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateAppointment()
  const update = useUpdateAppointment()
  const remove = useDeleteAppointment()
  const toast = useToast()
  const saving = create.isPending || update.isPending
  const future = date > today

  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found: Errors = {}
    if (!date) found.date = 'Escolha o dia.'
    if (time && !/^\d{2}:\d{2}$/.test(time)) found.time = 'Use um horário como 14:30.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const values = { on_date: date, at_time: time || null, notes: notes.trim() || null }
    try {
      if (appointment) {
        await update.mutateAsync({ id: appointment.id, changes: values })
        toast.show('Consulta atualizada.')
      } else {
        await create.mutateAsync({ ...values, doctor_id: doctor.id })
        toast.show(future ? 'Consulta marcada e na agenda.' : 'Consulta registrada.')
      }
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  async function onDelete() {
    if (!appointment) return
    try {
      await remove.mutateAsync(appointment.id)
      toast.show('Consulta excluída.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog
      title={
        appointment ? `Consulta de ${doctor.specialty}` : `Nova consulta de ${doctor.specialty}`
      }
      onClose={onClose}
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          Pode ser uma consulta que já aconteceu ou uma que está marcada. As duas vão para a agenda,
          e o retorno é contado a partir da mais recente.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-date`} label="Dia" error={errors.date}>
            <input
              {...a11y('date')}
              data-autofocus
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={field}
            />
          </Field>
          <Field id={`${id}-time`} label="Horário" optional error={errors.time}>
            <input
              {...a11y('time')}
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className={field}
            />
          </Field>
        </div>
        <Field id={`${id}-notes`} label="Anotações" optional>
          <textarea
            id={`${id}-notes`}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="O que foi pedido, exames, receitas…"
            className={`${field} py-2`}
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
            <p className="text-sm">Excluir esta consulta? Ela também sai da agenda.</p>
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
            {appointment ? (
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
