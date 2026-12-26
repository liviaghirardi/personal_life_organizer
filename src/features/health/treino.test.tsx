import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { WorkoutExercise, WorkoutSet } from '../../lib/db'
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

function exercise(overrides: Partial<WorkoutExercise> = {}): WorkoutExercise {
  return {
    id: 'e1',
    user_id: 'u',
    weekday: 2,
    name: 'Agachamento',
    target_sets: 3,
    target_reps: '8 a 12',
    notes: null,
    position: 0,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

let seq = 0
function set(overrides: Partial<WorkoutSet> = {}): WorkoutSet {
  seq++
  return {
    id: `s${seq}`,
    user_id: 'u',
    exercise_id: 'e1',
    exercise_name: 'Agachamento',
    done_on: TODAY,
    reps: 10,
    load_kg: 40,
    created_at: `2026-12-01T00:00:${String(seq).padStart(2, '0')}Z`,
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

const section = () => screen.findByRole('region', { name: 'Treino' })

describe('Saúde: treino', () => {
  it('sem plano, explica e abre no dia de hoje', async () => {
    renderApp('/saude')
    const s = await section()
    expect(await within(s).findByText(/Monte seu plano da semana/)).toBeInTheDocument()
    expect(within(s).getByRole('button', { name: 'Quarta, hoje' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(mocked.fetchWorkoutSets).toHaveBeenCalledWith('2026-12-21', '2027-01-03')
  })

  it('cria um exercício no dia escolhido, com validação', async () => {
    const user = userEvent.setup()
    mocked.fetchWorkoutExercises.mockResolvedValue([exercise({ weekday: 4, position: 0 })])
    mocked.createWorkoutExercise.mockResolvedValue(exercise())
    renderApp('/saude')

    const s = await section()
    await user.click(await within(s).findByRole('button', { name: /^Sexta/ }))
    await user.click(within(s).getByRole('button', { name: 'Novo exercício' }))
    const dialog = screen.getByRole('dialog', { name: 'Novo exercício' })
    expect(within(dialog).getByLabelText('Dia')).toHaveDisplayValue('Sexta')
    await user.type(within(dialog).getByLabelText(/Séries/), '30')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Dê um nome ao exercício.')).toBeInTheDocument()
    expect(
      within(dialog).getByText('Use um número de 1 a 20, ou deixe em branco.'),
    ).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Exercício'), 'Leg press')
    await user.clear(within(dialog).getByLabelText(/Séries/))
    await user.type(within(dialog).getByLabelText(/Séries/), '4')
    await user.type(within(dialog).getByLabelText(/Repetições/), '10')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createWorkoutExercise).toHaveBeenCalledWith({
        name: 'Leg press',
        weekday: 4,
        target_sets: 4,
        target_reps: '10',
        notes: null,
        position: 1,
      }),
    )
    expect(await screen.findByText('Exercício no plano.')).toBeInTheDocument()
  })

  it('mostra a semana passada, registra séries de hoje e compara', async () => {
    const user = userEvent.setup()
    mocked.fetchWorkoutExercises.mockResolvedValue([exercise()])
    let sets = [
      set({ done_on: '2026-12-23', reps: 10, load_kg: 40 }),
      set({ done_on: '2026-12-23', reps: 8, load_kg: 40 }),
    ]
    mocked.fetchWorkoutSets.mockImplementation(() => Promise.resolve(sets))
    mocked.createWorkoutSet.mockImplementation((values) => {
      const created = set({ ...values, load_kg: values.load_kg ?? null } as Partial<WorkoutSet>)
      sets = [...sets, created]
      return Promise.resolve(created)
    })
    mocked.deleteWorkoutSet.mockImplementation((id) => {
      sets = sets.filter((s) => s.id !== id)
      return Promise.resolve()
    })
    renderApp('/saude')

    const item = await within(await section()).findByRole('listitem', { name: 'Agachamento' })
    expect(item).toHaveTextContent('3 × 8 a 12')
    expect(item).toHaveTextContent(
      'Semana passada (23/12): 2 séries · até 40 kg · 720 kg de volume',
    )

    // Sugere a primeira série da semana passada.
    const form = within(item).getByRole('form', { name: 'Registrar série de Agachamento' })
    expect(within(form).getByLabelText('Repetições')).toHaveValue('10')
    expect(within(form).getByLabelText('Carga (kg)')).toHaveValue('40')
    await user.clear(within(form).getByLabelText('Carga (kg)'))
    await user.type(within(form).getByLabelText('Carga (kg)'), '42,5')
    await user.click(within(form).getByRole('button', { name: 'Registrar série' }))
    await waitFor(() =>
      expect(mocked.createWorkoutSet).toHaveBeenCalledWith({
        id: expect.any(String),
        exercise_id: 'e1',
        exercise_name: 'Agachamento',
        done_on: TODAY,
        reps: 10,
        load_kg: 42.5,
      }),
    )
    const today = await within(item).findByRole('list', { name: 'Séries de hoje em Agachamento' })
    expect(today).toHaveTextContent('1ª: 10 × 42,5 kg')
    expect(within(item).getByText('+2,5 kg na carga máxima')).toBeInTheDocument()

    await user.click(within(item).getByRole('button', { name: 'Apagar 1ª série de Agachamento' }))
    await waitFor(() => expect(mocked.deleteWorkoutSet).toHaveBeenCalled())
    await waitFor(() =>
      expect(
        within(item).queryByRole('list', { name: 'Séries de hoje em Agachamento' }),
      ).not.toBeInTheDocument(),
    )
  })

  it('recusa carga inválida e aceita série sem carga', async () => {
    const user = userEvent.setup()
    mocked.fetchWorkoutExercises.mockResolvedValue([exercise({ name: 'Flexão' })])
    mocked.createWorkoutSet.mockResolvedValue(set())
    renderApp('/saude')

    const item = await within(await section()).findByRole('listitem', { name: 'Flexão' })
    expect(item).toHaveTextContent('Sem registro na semana passada.')
    const form = within(item).getByRole('form', { name: 'Registrar série de Flexão' })
    await user.click(within(form).getByRole('button', { name: 'Registrar série' }))
    expect(within(form).getByText('Quantas repetições?')).toBeInTheDocument()

    await user.type(within(form).getByLabelText('Repetições'), '15')
    await user.type(within(form).getByLabelText('Carga (kg)'), 'muito')
    await user.click(within(form).getByRole('button', { name: 'Registrar série' }))
    expect(within(form).getByText('Use um peso como 42,5, ou deixe em branco.')).toBeInTheDocument()

    await user.clear(within(form).getByLabelText('Carga (kg)'))
    await user.click(within(form).getByRole('button', { name: 'Registrar série' }))
    await waitFor(() =>
      expect(mocked.createWorkoutSet).toHaveBeenCalledWith(
        expect.objectContaining({ reps: 15, load_kg: null }),
      ),
    )
  })

  it('em outro dia mostra só o plano, sem registrar séries', async () => {
    const user = userEvent.setup()
    mocked.fetchWorkoutExercises.mockResolvedValue([
      exercise(),
      exercise({ id: 'e2', name: 'Corrida', weekday: 5, target_sets: null, target_reps: null }),
    ])
    renderApp('/saude')

    const s = await section()
    await user.click(await within(s).findByRole('button', { name: 'Sábado, 1 exercício' }))
    const item = within(s).getByRole('listitem', { name: 'Corrida' })
    expect(within(s).getByText(/As séries são registradas no dia do treino/)).toBeInTheDocument()
    expect(within(item).queryByRole('form')).not.toBeInTheDocument()

    await user.click(within(s).getByRole('button', { name: /^Domingo/ }))
    expect(within(s).getByText(/Domingo é dia de descanso/)).toBeInTheDocument()
  })

  it('edita e tira um exercício do plano', async () => {
    const user = userEvent.setup()
    mocked.fetchWorkoutExercises.mockResolvedValue([exercise()])
    mocked.updateWorkoutExercise.mockResolvedValue()
    mocked.deleteWorkoutExercise.mockResolvedValue()
    renderApp('/saude')

    await user.click(await screen.findByRole('button', { name: 'Editar Agachamento' }))
    let dialog = screen.getByRole('dialog', { name: 'Editar exercício' })
    await user.selectOptions(within(dialog).getByLabelText('Dia'), 'Quinta')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateWorkoutExercise).toHaveBeenCalledWith('e1', {
        name: 'Agachamento',
        weekday: 3,
        target_sets: 3,
        target_reps: '8 a 12',
        notes: null,
        position: 0,
      }),
    )

    await user.click(screen.getByRole('button', { name: 'Editar Agachamento' }))
    dialog = screen.getByRole('dialog', { name: 'Editar exercício' })
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    await user.click(
      within(within(dialog).getByRole('group', { name: 'Confirmar exclusão' })).getByRole(
        'button',
        { name: 'Excluir' },
      ),
    )
    await waitFor(() => expect(mocked.deleteWorkoutExercise).toHaveBeenCalledWith('e1'))
    expect(
      await screen.findByText('Exercício tirado do plano. As séries continuam no histórico.'),
    ).toBeInTheDocument()
  })
})
