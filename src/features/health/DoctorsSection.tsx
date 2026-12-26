import { CalendarPlus, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { Appointment, Doctor } from '../../lib/db'
import { AppointmentForm } from './AppointmentForm'
import { DoctorForm } from './DoctorForm'
import {
  appointmentWhen,
  type DoctorStatus,
  doctorMeta,
  fullDate,
  intervalLabel,
  STATUS_LABELS,
  summarizeDoctors,
} from './doctors'
import { useDoctors } from './hooks'

const card = 'rounded-card border border-line bg-surface'

const STATUS_STYLE: Partial<Record<DoctorStatus, string>> = {
  atrasado: 'bg-rose-dust text-deep-aubergine',
  'em-breve': 'bg-butter text-deep-aubergine',
  marcada: 'bg-sage text-deep-aubergine',
}

type Dialog =
  | { kind: 'doctor'; doctor?: Doctor }
  | { kind: 'appointment'; doctor: Doctor; appointment?: Appointment }

/** Médicos: especialidades, consultas e quando voltar. */
export function DoctorsSection({ today }: { today: ISODate }) {
  const doctors = useDoctors()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const close = () => setDialog(null)
  const list = summarizeDoctors(doctors.data ?? [], today)

  return (
    <section aria-labelledby="medicos-titulo" className={`${card} p-5`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="medicos-titulo" className="font-display text-base font-semibold">
          Médicos
        </h2>
        {list.length > 0 && (
          <button
            type="button"
            onClick={() => setDialog({ kind: 'doctor' })}
            className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Nova especialidade
          </button>
        )}
      </div>

      {doctors.isError ? (
        <div className="mt-3 text-sm">
          <p>Não deu para carregar seus médicos agora.</p>
          <button
            type="button"
            onClick={() => void doctors.refetch()}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 hover:border-soft-lilac"
          >
            Tentar de novo
          </button>
        </div>
      ) : doctors.isPending ? (
        <p className="mt-3 text-muted">Carregando…</p>
      ) : list.length === 0 ? (
        <div className="mt-3 text-sm text-muted">
          <p>
            Anote as especialidades que você acompanha, como dermatologista ou dentista, e de quanto
            em quanto tempo voltar. O LUNÉ lembra na agenda quando for hora de marcar.
          </p>
          <button
            type="button"
            onClick={() => setDialog({ kind: 'doctor' })}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 text-plum hover:border-soft-lilac"
          >
            Adicionar especialidade
          </button>
        </div>
      ) : (
        <ul className="mt-2">
          {list.map((s) => {
            const pill = STATUS_LABELS[s.status]
            const details = [
              s.doctor.doctor_name,
              intervalLabel(s.doctor.interval_months),
              s.last && `última em ${fullDate(s.last.on_date)}`,
            ].filter(Boolean)
            return (
              <li
                key={s.doctor.id}
                aria-label={s.doctor.specialty}
                className="flex flex-col gap-2 border-b border-line-soft py-3 last:border-b-0"
              >
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{s.doctor.specialty}</p>
                    {details.length > 0 && (
                      <p className="text-sm text-muted">{details.join(' · ')}</p>
                    )}
                    <p className="mt-1 text-sm">{doctorMeta(s)}</p>
                    {s.doctor.contact && <p className="text-sm text-muted">{s.doctor.contact}</p>}
                  </div>
                  {pill && (
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_STYLE[s.status]}`}
                    >
                      {pill}
                    </span>
                  )}
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setDialog({ kind: 'appointment', doctor: s.doctor })}
                      aria-label={`Registrar consulta de ${s.doctor.specialty}`}
                      className="flex min-h-11 items-center gap-1.5 rounded-xl border border-line px-3 text-sm hover:border-soft-lilac"
                    >
                      <CalendarPlus size={16} strokeWidth={1.6} aria-hidden="true" />
                      Consulta
                    </button>
                    <button
                      type="button"
                      onClick={() => setDialog({ kind: 'doctor', doctor: s.doctor })}
                      aria-label={`Editar ${s.doctor.specialty}`}
                      className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
                    >
                      <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                {s.appointments.length > 0 && (
                  <details className="text-sm">
                    <summary className="flex min-h-11 cursor-pointer items-center text-plum">
                      {s.appointments.length === 1
                        ? '1 consulta registrada'
                        : `${s.appointments.length} consultas registradas`}
                    </summary>
                    <ul aria-label={`Consultas de ${s.doctor.specialty}`}>
                      {s.appointments.map((a) => (
                        <li key={a.id}>
                          <button
                            type="button"
                            onClick={() =>
                              setDialog({ kind: 'appointment', doctor: s.doctor, appointment: a })
                            }
                            className="flex min-h-11 w-full flex-col justify-center rounded-xl px-2 text-left hover:bg-porcelain"
                          >
                            <span>
                              {appointmentWhen(a)}
                              {a.on_date > today && ' (marcada)'}
                            </span>
                            {a.notes && (
                              <span className="block truncate text-muted">{a.notes}</span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {dialog?.kind === 'doctor' && <DoctorForm doctor={dialog.doctor} onClose={close} />}
      {dialog?.kind === 'appointment' && (
        <AppointmentForm
          doctor={dialog.doctor}
          appointment={dialog.appointment}
          today={today}
          onClose={close}
        />
      )}
    </section>
  )
}
