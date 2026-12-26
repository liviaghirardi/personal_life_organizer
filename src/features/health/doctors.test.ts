import type { Appointment, DoctorWithAppointments } from '../../lib/db'
import {
  addMonthsToDate,
  doctorMeta,
  intervalLabel,
  summarizeDoctor,
  summarizeDoctors,
} from './doctors'

const TODAY = '2026-12-30'

let seq = 0
function appt(on_date: string, overrides: Partial<Appointment> = {}): Appointment {
  seq++
  return {
    id: `a${seq}`,
    user_id: 'u',
    doctor_id: 'd1',
    on_date,
    at_time: null,
    notes: null,
    item_id: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

function doctor(overrides: Partial<DoctorWithAppointments> = {}): DoctorWithAppointments {
  return {
    id: 'd1',
    user_id: 'u',
    specialty: 'Dermatologia',
    doctor_name: null,
    contact: null,
    interval_months: 6,
    notes: null,
    return_item_id: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    appointments: [],
    ...overrides,
  }
}

describe('médicos', () => {
  it('soma meses como o Postgres, prendendo no fim do mês', () => {
    expect(addMonthsToDate('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonthsToDate('2028-01-31', 1)).toBe('2028-02-29')
    expect(addMonthsToDate('2026-01-31', 6)).toBe('2026-07-31')
    expect(addMonthsToDate('2026-08-31', 6)).toBe('2027-02-28')
    expect(addMonthsToDate('2026-11-15', 14)).toBe('2028-01-15')
  })

  it('retorno = consulta mais recente + intervalo', () => {
    const s = summarizeDoctor(
      doctor({ appointments: [appt('2026-03-10'), appt('2026-09-15', { at_time: '14:30:00' })] }),
      TODAY,
    )
    expect(s.last?.on_date).toBe('2026-09-15')
    expect(s.upcoming).toBeNull()
    expect(s.nextReturn).toBe('2027-03-15')
    expect(s.status).toBe('em-dia')
    expect(doctorMeta(s)).toBe('Próximo retorno em 15/03/2027')
  })

  it('retorno em breve, atrasado e consulta marcada', () => {
    const soon = summarizeDoctor(doctor({ appointments: [appt('2026-07-20')] }), TODAY)
    expect(soon.nextReturn).toBe('2027-01-20')
    expect(soon.status).toBe('em-breve')

    const late = summarizeDoctor(doctor({ appointments: [appt('2026-05-01')] }), TODAY)
    expect(late.status).toBe('atrasado')
    expect(doctorMeta(late)).toBe('O retorno era em 01/11/2026. Que tal marcar?')

    const booked = summarizeDoctor(
      doctor({
        appointments: [
          appt('2026-05-01'),
          appt('2027-02-10', { at_time: '09:00:00' }),
          appt('2027-01-12'),
        ],
      }),
      TODAY,
    )
    // A marcada mais próxima; o retorno conta a partir da mais recente.
    expect(booked.upcoming?.on_date).toBe('2027-01-12')
    expect(booked.last?.on_date).toBe('2026-05-01')
    expect(booked.nextReturn).toBe('2027-08-10')
    expect(booked.status).toBe('marcada')
    expect(doctorMeta(booked)).toBe('Consulta marcada para 12/01/2027')
  })

  it('sem intervalo ou sem consulta', () => {
    const noInterval = summarizeDoctor(
      doctor({ interval_months: null, appointments: [appt('2026-05-01')] }),
      TODAY,
    )
    expect(noInterval.nextReturn).toBeNull()
    expect(noInterval.status).toBe('sem-intervalo')
    const none = summarizeDoctor(doctor(), TODAY)
    expect(none.status).toBe('sem-consulta')
    expect(doctorMeta(none)).toBe('Nenhuma consulta registrada ainda')
  })

  it('ordena pelo que pede atenção primeiro', () => {
    const list = summarizeDoctors(
      [
        doctor({ id: '1', specialty: 'Oftalmo', appointments: [appt('2026-11-01')] }),
        doctor({ id: '2', specialty: 'Dentista', appointments: [appt('2026-05-01')] }),
        doctor({ id: '3', specialty: 'Cardio', appointments: [] }),
        doctor({ id: '4', specialty: 'Gineco', appointments: [appt('2027-01-05')] }),
        doctor({ id: '5', specialty: 'Dermato', appointments: [appt('2026-07-20')] }),
      ],
      TODAY,
    )
    expect(list.map((s) => [s.doctor.specialty, s.status])).toEqual([
      ['Dentista', 'atrasado'],
      ['Dermato', 'em-breve'],
      ['Gineco', 'marcada'],
      ['Oftalmo', 'em-dia'],
      ['Cardio', 'sem-consulta'],
    ])
  })

  it('descreve o intervalo', () => {
    expect(intervalLabel(null)).toBeNull()
    expect(intervalLabel(1)).toBe('Todo mês')
    expect(intervalLabel(6)).toBe('A cada 6 meses')
    expect(intervalLabel(12)).toBe('Todo ano')
    expect(intervalLabel(24)).toBe('A cada 2 anos')
  })
})
