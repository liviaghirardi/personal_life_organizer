import { CalendarPlus, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { Appointment, Doctor } from '../../lib/db'
import { type BadgeTone, Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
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

const STATUS_STYLE: Partial<Record<DoctorStatus, BadgeTone>> = {
  atrasado: 'butter',
  'em-breve': 'butter',
  marcada: 'sage',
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
    <Card aria-labelledby="medicos-titulo" as="section">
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
          <Button onClick={() => void doctors.refetch()} variant="secondary" className="mt-3">
            Tentar de novo
          </Button>
        </div>
      ) : doctors.isPending ? (
        <p className="mt-3 text-muted">Carregando…</p>
      ) : list.length === 0 ? (
        <div className="mt-3 text-sm text-muted">
          <p>
            Anote as especialidades que você acompanha, como dermatologista ou dentista, e de quanto
            em quanto tempo voltar. O LUNÉ lembra na agenda quando for hora de marcar.
          </p>
          <Button
            onClick={() => setDialog({ kind: 'doctor' })}
            variant="secondary"
            className="mt-3 text-plum"
          >
            Adicionar especialidade
          </Button>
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
                  {pill && <Badge tone={STATUS_STYLE[s.status]}>{pill}</Badge>}
                  <div className="flex gap-1">
                    <Button
                      onClick={() => setDialog({ kind: 'appointment', doctor: s.doctor })}
                      aria-label={`Registrar consulta de ${s.doctor.specialty}`}
                      variant="secondary"
                      size="sm"
                    >
                      <CalendarPlus size={16} strokeWidth={1.6} aria-hidden="true" />
                      Consulta
                    </Button>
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
    </Card>
  )
}
