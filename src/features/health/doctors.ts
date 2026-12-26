/**
 * Contas dos médicos: última consulta, consulta marcada e próximo retorno.
 * O retorno é a última consulta (a mais recente, mesmo marcada) + o
 * intervalo, igual ao lembrete que o banco põe na agenda.
 */
import { daysBetween, type ISODate, makeISODate } from '../../lib/dates'
import type { Appointment, DoctorWithAppointments } from '../../lib/db'

/** Soma meses; 31/01 + 1 mês = 28/02 (ou 29), como o Postgres faz. */
export function addMonthsToDate(date: ISODate, months: number): ISODate {
  const [y, m, d] = date.split('-').map(Number)
  const total = y * 12 + (m - 1) + months
  const year = Math.floor(total / 12)
  const month = (total % 12) + 1
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return makeISODate(year, month, Math.min(d, last)) as ISODate
}

/** "31/07/2026". */
export function fullDate(date: ISODate): string {
  const [y, m, d] = date.split('-')
  return `${d}/${m}/${y}`
}

/** Retorno a menos disso entra em "em breve". */
export const SOON_DAYS = 30

export type DoctorStatus =
  'atrasado' | 'em-breve' | 'marcada' | 'em-dia' | 'sem-intervalo' | 'sem-consulta'

export type DoctorSummary = {
  doctor: DoctorWithAppointments
  /** Consultas da mais recente para a mais antiga. */
  appointments: Appointment[]
  /** Última consulta até hoje. */
  last: Appointment | null
  /** Próxima consulta marcada, depois de hoje. */
  upcoming: Appointment | null
  /** Data do lembrete de retorno; null sem intervalo ou sem consulta. */
  nextReturn: ISODate | null
  status: DoctorStatus
}

const ORDER: Record<DoctorStatus, number> = {
  atrasado: 0,
  'em-breve': 1,
  marcada: 2,
  'em-dia': 3,
  'sem-intervalo': 4,
  'sem-consulta': 5,
}

export function summarizeDoctor(doctor: DoctorWithAppointments, today: ISODate): DoctorSummary {
  const appointments = [...doctor.appointments].sort(
    (a, b) =>
      b.on_date.localeCompare(a.on_date) || (b.at_time ?? '').localeCompare(a.at_time ?? ''),
  )
  const last = appointments.find((a) => a.on_date <= today) ?? null
  const upcoming = appointments.filter((a) => a.on_date > today).at(-1) ?? null
  const latest = appointments[0]?.on_date
  const nextReturn =
    doctor.interval_months && latest ? addMonthsToDate(latest, doctor.interval_months) : null
  let status: DoctorStatus
  if (upcoming) status = 'marcada'
  else if (nextReturn && nextReturn < today) status = 'atrasado'
  else if (nextReturn && daysBetween(today, nextReturn) <= SOON_DAYS) status = 'em-breve'
  else if (nextReturn) status = 'em-dia'
  else status = appointments.length ? 'sem-intervalo' : 'sem-consulta'
  return { doctor, appointments, last, upcoming, nextReturn, status }
}

/** Primeiro o que pede atenção: atrasados, em breve, marcados; depois pelo nome. */
export function summarizeDoctors(
  doctors: DoctorWithAppointments[],
  today: ISODate,
): DoctorSummary[] {
  return doctors
    .map((d) => summarizeDoctor(d, today))
    .sort(
      (a, b) =>
        ORDER[a.status] - ORDER[b.status] ||
        (a.nextReturn ?? a.upcoming?.on_date ?? '').localeCompare(
          b.nextReturn ?? b.upcoming?.on_date ?? '',
        ) ||
        a.doctor.specialty.localeCompare(b.doctor.specialty, 'pt-BR'),
    )
}

export const STATUS_LABELS: Partial<Record<DoctorStatus, string>> = {
  atrasado: 'Retorno atrasado',
  'em-breve': 'Retorno em breve',
  marcada: 'Consulta marcada',
}

/** "12/03/2027 às 14:30" ou só a data. */
export const appointmentWhen = (a: Appointment) =>
  a.at_time ? `${fullDate(a.on_date)} às ${a.at_time.slice(0, 5)}` : fullDate(a.on_date)

/** Frase principal do cartão. */
export function doctorMeta(s: DoctorSummary): string {
  switch (s.status) {
    case 'marcada':
      return `Consulta marcada para ${appointmentWhen(s.upcoming!)}`
    case 'atrasado':
      return `O retorno era em ${fullDate(s.nextReturn!)}. Que tal marcar?`
    case 'em-breve':
    case 'em-dia':
      return `Próximo retorno em ${fullDate(s.nextReturn!)}`
    case 'sem-intervalo':
      return 'Sem retorno periódico'
    case 'sem-consulta':
      return 'Nenhuma consulta registrada ainda'
  }
}

/** "A cada 6 meses", "A cada ano", "A cada 2 anos" ou null. */
export function intervalLabel(months: number | null): string | null {
  if (!months) return null
  if (months === 1) return 'Todo mês'
  if (months % 12 === 0) return months === 12 ? 'Todo ano' : `A cada ${months / 12} anos`
  return `A cada ${months} meses`
}
