import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Meal, MealCheck, WaterDay } from '../../lib/db'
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

function meal(overrides: Partial<Meal> = {}): Meal {
  return {
    id: 'm1',
    user_id: 'u',
    name: 'Café da manhã',
    at_time: '07:30:00',
    notes: null,
    created_at: '2026-12-01T12:00:00Z',
    updated_at: '2026-12-01T12:00:00Z',
    ...overrides,
  }
}

const check = (meal_id: string, day: string): MealCheck => ({
  meal_id,
  day,
  user_id: 'u',
  created_at: `${day}T12:00:00Z`,
})

const water = (day: string, ml: number, goal_ml = 2000): WaterDay => ({
  user_id: 'u',
  day,
  ml,
  goal_ml,
  updated_at: `${day}T12:00:00Z`,
})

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

describe('Saúde: dieta', () => {
  it('sem plano, explica e oferece montar', async () => {
    renderApp('/saude')
    const section = await screen.findByRole('region', { name: 'Refeições de hoje' })
    expect(within(section).getByRole('button', { name: 'Montar o plano' })).toBeInTheDocument()
    expect(mocked.fetchMealChecks).toHaveBeenCalledWith('2026-12-28', '2027-01-03')
  })

  it('cria uma refeição, com validação', async () => {
    const user = userEvent.setup()
    mocked.createMeal.mockResolvedValue(meal())
    renderApp('/saude')

    await user.click(await screen.findByRole('button', { name: 'Montar o plano' }))
    const dialog = screen.getByRole('dialog', { name: 'Nova refeição' })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Dê um nome à refeição.')).toBeInTheDocument()
    expect(within(dialog).getByText('Escolha o horário.')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Nome'), ' Lanche da tarde ')
    await user.type(within(dialog).getByLabelText('Horário'), '16:00')
    await user.type(within(dialog).getByLabelText(/O que comer/), 'Fruta e castanhas')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createMeal).toHaveBeenCalledWith({
        name: 'Lanche da tarde',
        at_time: '16:00',
        notes: 'Fruta e castanhas',
      }),
    )
    expect(await screen.findByText('Refeição no plano.')).toBeInTheDocument()
  })

  it('mostra o checklist em ordem de horário e marca e desmarca', async () => {
    const user = userEvent.setup()
    mocked.fetchMeals.mockResolvedValue([
      meal({ id: 'm2', name: 'Almoço', at_time: '12:30:00' }),
      meal({ id: 'm1', name: 'Café da manhã', at_time: '07:30:00' }),
    ])
    // Banco de mentira: marcar e desmarcar muda o que a próxima busca devolve.
    let checks = [check('m1', TODAY)]
    mocked.fetchMealChecks.mockImplementation(() => Promise.resolve(checks))
    mocked.checkMeal.mockImplementation((id, day) => {
      checks = [...checks, check(id, day)]
      return Promise.resolve()
    })
    mocked.uncheckMeal.mockImplementation((id, day) => {
      checks = checks.filter((c) => !(c.meal_id === id && c.day === day))
      return Promise.resolve()
    })
    renderApp('/saude')

    const section = await screen.findByRole('region', { name: 'Refeições de hoje' })
    const boxes = await within(section).findAllByRole('checkbox')
    expect(boxes.map((b) => b.closest('label')!.textContent)).toEqual([
      '07:30Café da manhã, às 07:30',
      '12:30Almoço, às 12:30',
    ])
    expect(within(section).getByText('1 de 2 feitas')).toBeInTheDocument()

    const lunch = within(section).getByRole('checkbox', { name: 'Almoço, às 12:30' })
    await user.click(lunch)
    expect(lunch).toBeChecked()
    expect(within(section).getByText('2 de 2 feitas')).toBeInTheDocument()
    await waitFor(() => expect(mocked.checkMeal).toHaveBeenCalledWith('m2', TODAY))

    await user.click(within(section).getByRole('checkbox', { name: 'Café da manhã, às 07:30' }))
    await waitFor(() => expect(mocked.uncheckMeal).toHaveBeenCalledWith('m1', TODAY))
  })

  it('volta a marcação se o banco recusar', async () => {
    const user = userEvent.setup()
    mocked.fetchMeals.mockResolvedValue([meal()])
    mocked.checkMeal.mockRejectedValue(new Error('rede'))
    renderApp('/saude')

    const box = await screen.findByRole('checkbox', { name: 'Café da manhã, às 07:30' })
    await user.click(box)
    expect(await screen.findByText('Não deu para marcar agora. Tente de novo.')).toBeInTheDocument()
    expect(box).not.toBeChecked()
  })

  it('conta a água com a meta diária', async () => {
    const user = userEvent.setup()
    let ml = 1500
    mocked.fetchWaterDays.mockImplementation(() => Promise.resolve([water(TODAY, ml)]))
    mocked.addWater.mockImplementation((day, delta) => {
      ml = Math.max(0, ml + delta)
      return Promise.resolve(water(day, ml))
    })
    renderApp('/saude')

    const section = await screen.findByRole('region', { name: 'Água' })
    expect(within(section).getByText('1,5 L')).toBeInTheDocument()
    expect(section).toHaveTextContent('de 2 L')
    expect(section).toHaveTextContent('Faltam 500 ml, uns 2 copos.')
    expect(within(section).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '75')

    await user.click(within(section).getByRole('button', { name: '+ 1 copo (250 ml)' }))
    await waitFor(() => expect(mocked.addWater).toHaveBeenCalledWith(TODAY, 250))
    expect(await within(section).findByText('1,75 L')).toBeInTheDocument()

    await user.click(within(section).getByRole('button', { name: 'Tirar 1 copo' }))
    await waitFor(() => expect(mocked.addWater).toHaveBeenCalledWith(TODAY, -250))
  })

  it('comemora quando bate a meta e deixa ajustar a meta', async () => {
    const user = userEvent.setup()
    mocked.fetchWaterDays.mockResolvedValue([water(TODAY, 2000)])
    mocked.saveDietSettings.mockResolvedValue()
    renderApp('/saude')

    const section = await screen.findByRole('region', { name: 'Água' })
    expect(
      await within(section).findByText('Meta do dia batida. Seu corpo agradece!'),
    ).toBeInTheDocument()

    await user.click(within(section).getByRole('button', { name: 'Ajustar meta' }))
    const dialog = screen.getByRole('dialog', { name: 'Meta de água' })
    const goal = within(dialog).getByLabelText('Meta por dia (litros)')
    expect(goal).toHaveValue('2')
    await user.clear(goal)
    await user.type(goal, '20')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Use um valor entre 0,25 e 10 litros.')).toBeInTheDocument()

    await user.clear(goal)
    await user.type(goal, '2,5')
    const glass = within(dialog).getByLabelText('Tamanho do copo (ml)')
    await user.clear(glass)
    await user.type(glass, '300')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.saveDietSettings).toHaveBeenCalledWith({ water_goal_ml: 2500, glass_ml: 300 }),
    )
  })

  it('mostra o histórico da semana', async () => {
    mocked.fetchMeals.mockResolvedValue([
      meal(),
      meal({ id: 'm2', name: 'Almoço', at_time: '12:30:00' }),
    ])
    mocked.fetchMealChecks.mockResolvedValue([
      check('m1', '2026-12-28'),
      check('m2', '2026-12-28'),
      check('m1', '2026-12-29'),
    ])
    mocked.fetchWaterDays.mockResolvedValue([water('2026-12-28', 2000), water('2026-12-29', 750)])
    renderApp('/saude')

    const section = await screen.findByRole('region', { name: 'Esta semana' })
    expect(section).toHaveTextContent('Água na meta em 1 de 3 dias · 3 de 6 refeições feitas')
    expect(
      within(section).getByRole('listitem', { name: 'seg: 2 de 2 refeições, 2 L de água' }),
    ).toBeInTheDocument()
    expect(
      within(section).getByRole('listitem', { name: 'ter: 1 de 2 refeições, 750 ml de água' }),
    ).toBeInTheDocument()
    expect(
      within(section).getByRole('listitem', { name: 'qui, ainda não chegou' }),
    ).toBeInTheDocument()
  })

  it('edita e exclui uma refeição', async () => {
    const user = userEvent.setup()
    mocked.fetchMeals.mockResolvedValue([meal()])
    mocked.updateMeal.mockResolvedValue()
    mocked.deleteMeal.mockResolvedValue()
    renderApp('/saude')

    await user.click(await screen.findByRole('button', { name: 'Editar Café da manhã' }))
    let dialog = screen.getByRole('dialog', { name: 'Editar refeição' })
    const time = within(dialog).getByLabelText('Horário')
    expect(time).toHaveValue('07:30')
    await user.clear(time)
    await user.type(time, '08:00')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateMeal).toHaveBeenCalledWith('m1', {
        name: 'Café da manhã',
        at_time: '08:00',
        notes: null,
      }),
    )

    await user.click(screen.getByRole('button', { name: 'Editar Café da manhã' }))
    dialog = screen.getByRole('dialog', { name: 'Editar refeição' })
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    await user.click(
      within(within(dialog).getByRole('group', { name: 'Confirmar exclusão' })).getByRole(
        'button',
        { name: 'Excluir' },
      ),
    )
    await waitFor(() => expect(mocked.deleteMeal).toHaveBeenCalledWith('m1'))
  })
})
