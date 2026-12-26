import { QueryClient } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Appointment, DoctorWithAppointments } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as shoppingApi from '../shopping/api'
import * as api from './api'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
vi.mock('../shopping/api')
const mocked = vi.mocked(api)

// Quarta-feira, 30/12/2026.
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
    doctor_name: 'Dra. Ana',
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

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 30, 10, 0))
  mocked.fetchMeals.mockResolvedValue([])
  mocked.fetchDietSettings.mockResolvedValue(null)
  mocked.fetchMealChecks.mockResolvedValue([])
  mocked.fetchWaterDays.mockResolvedValue([])
  mocked.fetchWorkoutExercises.mockResolvedValue([])
  mocked.fetchWorkoutSets.mockResolvedValue([])
  mocked.fetchDoctors.mockResolvedValue([])
  mocked.fetchSkincareProducts.mockResolvedValue([])
  mocked.fetchSkincareSteps.mockResolvedValue([])
  mocked.fetchSkincareChecks.mockResolvedValue([])
  vi.mocked(shoppingApi).fetchPendingShopping.mockResolvedValue([])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  vi.mocked(itemsApi).fetchCompletions.mockResolvedValue([])
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
})
afterEach(() => vi.useRealTimers())

const section = () => screen.findByRole('region', { name: 'Médicos' })

describe('Saúde: médicos', () => {
  it('sem especialidades, explica e oferece adicionar', async () => {
    renderApp('/saude')
    const s = await section()
    expect(
      await within(s).findByRole('button', { name: 'Adicionar especialidade' }),
    ).toBeInTheDocument()
  })

  it('cria uma especialidade com retorno', async () => {
    const user = userEvent.setup()
    mocked.createDoctor.mockResolvedValue(doctor())
    renderApp('/saude')

    await user.click(
      await within(await section()).findByRole('button', { name: 'Adicionar especialidade' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Nova especialidade' })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Qual é a especialidade?')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Especialidade'), 'Dentista')
    await user.type(within(dialog).getByLabelText(/Médico ou clínica/), 'Dr. Paulo')
    await user.selectOptions(within(dialog).getByLabelText('Retorno'), 'Outro intervalo')
    await user.type(within(dialog).getByLabelText('A cada quantos meses'), '99')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Use de 1 a 60 meses.')).toBeInTheDocument()

    await user.selectOptions(within(dialog).getByLabelText('Retorno'), 'A cada 6 meses')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createDoctor).toHaveBeenCalledWith({
        specialty: 'Dentista',
        doctor_name: 'Dr. Paulo',
        contact: null,
        interval_months: 6,
        notes: null,
      }),
    )
  })

  it('mostra o próximo retorno e o que pede atenção primeiro', async () => {
    mocked.fetchDoctors.mockResolvedValue([
      doctor({ appointments: [appt('2026-09-15', { notes: 'Pele ok' })] }),
      doctor({
        id: 'd2',
        specialty: 'Dentista',
        doctor_name: null,
        interval_months: 6,
        appointments: [appt('2026-05-01', { doctor_id: 'd2' })],
      }),
      doctor({
        id: 'd3',
        specialty: 'Ginecologia',
        doctor_name: null,
        interval_months: 12,
        appointments: [appt('2027-01-12', { doctor_id: 'd3', at_time: '09:30:00' })],
      }),
    ])
    renderApp('/saude')

    const s = await section()
    const items = await within(s).findAllByRole('listitem', {
      name: /^(Dermatologia|Dentista|Ginecologia)$/,
    })
    expect(items.map((li) => li.getAttribute('aria-label'))).toEqual([
      'Dentista',
      'Ginecologia',
      'Dermatologia',
    ])

    const dentist = within(s).getByRole('listitem', { name: 'Dentista' })
    expect(dentist).toHaveTextContent('O retorno era em 01/11/2026. Que tal marcar?')
    expect(within(dentist).getByText('Retorno atrasado')).toBeInTheDocument()

    const gyn = within(s).getByRole('listitem', { name: 'Ginecologia' })
    expect(gyn).toHaveTextContent('Consulta marcada para 12/01/2027 às 09:30')
    expect(gyn).toHaveTextContent('Todo ano')

    const derm = within(s).getByRole('listitem', { name: 'Dermatologia' })
    expect(derm).toHaveTextContent('Dra. Ana · A cada 6 meses · última em 15/09/2026')
    expect(derm).toHaveTextContent('Próximo retorno em 15/03/2027')
    expect(derm).toHaveTextContent('1 consulta registrada')
  })

  it('registra uma consulta e edita e exclui uma registrada', async () => {
    const user = userEvent.setup()
    mocked.fetchDoctors.mockResolvedValue([
      doctor({ appointments: [appt('2026-09-15', { id: 'a-old', notes: 'Pele ok' })] }),
    ])
    mocked.createAppointment.mockResolvedValue(appt('2027-03-10'))
    mocked.updateAppointment.mockResolvedValue()
    mocked.deleteAppointment.mockResolvedValue()
    renderApp('/saude')

    const s = await section()
    await user.click(
      await within(s).findByRole('button', { name: 'Registrar consulta de Dermatologia' }),
    )
    let dialog = screen.getByRole('dialog', { name: 'Nova consulta de Dermatologia' })
    const date = within(dialog).getByLabelText('Dia')
    expect(date).toHaveValue(TODAY)
    await user.clear(date)
    await user.type(date, '2027-03-10')
    await user.type(within(dialog).getByLabelText(/Horário/), '14:30')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createAppointment).toHaveBeenCalledWith({
        doctor_id: 'd1',
        on_date: '2027-03-10',
        at_time: '14:30',
        notes: null,
      }),
    )
    expect(await screen.findByText('Consulta marcada e na agenda.')).toBeInTheDocument()

    const derm = within(s).getByRole('listitem', { name: 'Dermatologia' })
    await user.click(within(derm).getByText('1 consulta registrada'))
    await user.click(within(derm).getByRole('button', { name: /15\/09\/2026/ }))
    dialog = screen.getByRole('dialog', { name: 'Consulta de Dermatologia' })
    expect(within(dialog).getByLabelText(/Anotações/)).toHaveValue('Pele ok')
    await user.type(within(dialog).getByLabelText(/Anotações/), ', voltar em março')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateAppointment).toHaveBeenCalledWith('a-old', {
        on_date: '2026-09-15',
        at_time: null,
        notes: 'Pele ok, voltar em março',
      }),
    )

    await user.click(within(derm).getByRole('button', { name: /15\/09\/2026/ }))
    dialog = screen.getByRole('dialog', { name: 'Consulta de Dermatologia' })
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    await user.click(
      within(within(dialog).getByRole('group', { name: 'Confirmar exclusão' })).getByRole(
        'button',
        { name: 'Excluir' },
      ),
    )
    await waitFor(() => expect(mocked.deleteAppointment).toHaveBeenCalledWith('a-old'))
  })

  it('a agenda é avisada depois de registrar a consulta', async () => {
    const user = userEvent.setup()
    const invalidate = vi.spyOn(QueryClient.prototype, 'invalidateQueries')
    mocked.fetchDoctors.mockResolvedValue([doctor()])
    mocked.createAppointment.mockResolvedValue(appt(TODAY))
    renderApp('/saude')

    await user.click(
      await screen.findByRole('button', { name: 'Registrar consulta de Dermatologia' }),
    )
    await user.click(
      within(screen.getByRole('dialog', { name: 'Nova consulta de Dermatologia' })).getByRole(
        'button',
        { name: 'Salvar' },
      ),
    )
    expect(await screen.findByText('Consulta registrada.')).toBeInTheDocument()
    // Consulta e retorno viram itens: a agenda precisa recarregar.
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['items'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['doctors'] })
    invalidate.mockRestore()
  })

  it('edita o intervalo e exclui a especialidade', async () => {
    const user = userEvent.setup()
    mocked.fetchDoctors.mockResolvedValue([doctor({ interval_months: 18 })])
    mocked.updateDoctor.mockResolvedValue()
    mocked.deleteDoctor.mockResolvedValue()
    renderApp('/saude')

    await user.click(await screen.findByRole('button', { name: 'Editar Dermatologia' }))
    let dialog = screen.getByRole('dialog', { name: 'Editar especialidade' })
    // 18 meses não está na lista: abre no campo livre.
    expect(within(dialog).getByLabelText('Retorno')).toHaveDisplayValue('Outro intervalo')
    expect(within(dialog).getByLabelText('A cada quantos meses')).toHaveValue('18')
    await user.selectOptions(within(dialog).getByLabelText('Retorno'), 'Todo ano')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateDoctor).toHaveBeenCalledWith(
        'd1',
        expect.objectContaining({ interval_months: 12 }),
      ),
    )

    await user.click(screen.getByRole('button', { name: 'Editar Dermatologia' }))
    dialog = screen.getByRole('dialog', { name: 'Editar especialidade' })
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    await user.click(
      within(within(dialog).getByRole('group', { name: 'Confirmar exclusão' })).getByRole(
        'button',
        { name: 'Excluir' },
      ),
    )
    await waitFor(() => expect(mocked.deleteDoctor).toHaveBeenCalledWith('d1'))
  })
})
