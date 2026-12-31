import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Book, FinancialGoal, GoalCheckin, Item } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as financeApi from '../finance/api'
import type { GoalProgress } from '../finance/finance'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as libraryApi from '../library/api'
import { lock, setPin } from '../pin/pin'
import * as api from './api'
import {
  countText,
  goalState,
  goalStates,
  type GoalWithCheckins,
  parseMonth,
  parseNumber,
  periodBounds,
  reachesTarget,
} from './goals'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
vi.mock('../library/api')
vi.mock('../finance/api')
const mocked = vi.mocked(api)
const finance = vi.mocked(financeApi)

const TODAY = '2027-03-10'

const checkin = (overrides: Partial<GoalCheckin> = {}): GoalCheckin => ({
  id: 'c1',
  user_id: 'u',
  goal_id: 'g1',
  checked_on: '2027-03-05',
  value: null,
  note: null,
  created_at: '',
  updated_at: '',
  ...overrides,
})

const goal = (overrides: Partial<GoalWithCheckins> = {}): GoalWithCheckins => ({
  id: 'g1',
  user_id: 'u',
  title: 'Conseguir um estágio',
  description: null,
  area: 'metas',
  period: 'ano',
  period_start: '2027-01-01',
  parent_id: null,
  target_value: null,
  unit: null,
  source: 'manual',
  habit_item_id: null,
  financial_goal_id: null,
  achieved_on: null,
  position: 0,
  created_at: '',
  updated_at: '',
  goal_checkins: [],
  ...overrides,
})

const month = (overrides: Partial<GoalWithCheckins> = {}) =>
  goal({
    id: 'm1',
    period: 'mes',
    period_start: '2027-03-01',
    title: 'Revisar currículo',
    ...overrides,
  })

const financial = {
  id: 'f1',
  name: 'Reserva',
  target_amount: 4000,
  starting_amount: 1000,
  target_date: null,
  position: 0,
} as FinancialGoal

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  lock()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 2, 10, 10, 0))
  mocked.fetchGoals.mockResolvedValue([])
  mocked.fetchGoalYear.mockResolvedValue(2027)
  mocked.fetchHabitCounts.mockResolvedValue({})
  finance.fetchGoals.mockResolvedValue([financial])
  finance.fetchReserveMovements.mockResolvedValue([
    { goal_id: 'f1', pot_id: null, kind: 'saida', amount: 600 },
  ])
  vi.mocked(libraryApi).fetchBooks.mockResolvedValue([])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  vi.mocked(itemsApi).fetchCompletions.mockResolvedValue([])
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
})
afterEach(() => vi.useRealTimers())

describe('regras', () => {
  const none = { financeLocked: false }

  it('período da meta', () => {
    expect(periodBounds(goal())).toEqual({ from: '2027-01-01', to: '2027-12-31' })
    expect(periodBounds(month({ period_start: '2028-02-01' }))).toEqual({
      from: '2028-02-01',
      to: '2028-02-29',
    })
  })

  it('check-ins: vale o total do último dia com número', () => {
    const g = goal({
      target_value: 40,
      unit: 'horas',
      goal_checkins: [
        checkin({ value: 26.5, checked_on: '2027-03-08' }),
        checkin({ value: 30, checked_on: '2027-03-01' }),
        checkin({ note: 'x', checked_on: '2027-03-09' }),
      ],
    })
    expect(goalState(g, none)).toEqual({ reached: false, percent: 66, text: '26,5 de 40 horas' })
    expect(goalState({ ...g, target_value: 26.5 }, none)).toMatchObject({
      reached: true,
      percent: 100,
    })
  })

  it('só o check-in que chega no alvo conta como meta alcançada', () => {
    const g = goal({ target_value: 10, goal_checkins: [checkin({ value: 6 })] })
    const on = (value: number | null, checked_on = TODAY) => ({ checked_on, value })
    expect(reachesTarget(g, on(10))).toBe(true)
    expect(reachesTarget(g, on(9))).toBe(false)
    expect(reachesTarget(g, on(null))).toBe(false)
    // Anotado num dia anterior ao último: não muda o total.
    expect(reachesTarget(g, on(10, '2027-03-01'))).toBe(false)
    const done = goal({ target_value: 10, goal_checkins: [checkin({ value: 10 })] })
    expect(reachesTarget(done, on(12))).toBe(false)
    expect(reachesTarget(goal(), on(null))).toBe(false)
  })

  it('leitura: só os livros terminados no período', () => {
    const books = ['2027-03-01', '2027-03-31', '2027-04-01', null].map(
      (finished_on) => ({ finished_on }) as Book,
    )
    const g = { source: 'leitura', target_value: 3 } as const
    expect(goalState(month(g), { ...none, books }).text).toBe('2 de 3 livros')
    expect(goalState(goal(g), { ...none, books }).reached).toBe(true)
    expect(goalState(goal(g), none).percent).toBeNull()
  })

  it('hábito e finanças excluídos não viram progresso zero', () => {
    expect(goalState(goal({ source: 'habito', target_value: 5 }), none)).toMatchObject({
      percent: null,
      text: 'O hábito foi excluído',
    })
    expect(goalState(goal({ source: 'financeiro' }), none).text).toMatch(/excluída/)
  })

  it('com o PIN fechado, nenhum valor aparece', () => {
    const finances = [{ goal: financial, saved: 1600, ratio: 0.4, reached: false } as GoalProgress]
    const g = goal({ source: 'financeiro', financial_goal_id: 'f1' })
    expect(goalState(g, { financeLocked: false, finances })).toMatchObject({
      percent: 40,
      text: 'R$ 1.600,00 de R$ 4.000,00',
    })
    const closed = goalState(g, { financeLocked: true, finances })
    expect(closed.percent).toBeNull()
    expect(closed.text).not.toMatch(/R\$/)
  })

  it('meta do ano sem número avança com as do mês, mas não se conclui sozinha', () => {
    const part = { parent_id: 'g1', achieved_on: TODAY }
    const states = goalStates(
      [goal(), month(part), month({ ...part, id: 'm2', achieved_on: null })],
      none,
    )
    expect(states.get('g1')).toEqual({ reached: false, percent: 50, text: '1 de 2 metas do mês' })
    expect(goalStates([goal(), month(part)], none).get('g1')).toMatchObject({
      reached: false,
      percent: 100,
    })
    expect(countText([...states.values()])).toBe('1 alcançada · 2 em andamento')
  })

  it('lê mês e números', () => {
    expect(parseMonth('2026-12', TODAY)).toBe('2026-12')
    expect(parseMonth('2026-13', TODAY)).toBe('2027-03')
    expect(parseMonth(null, TODAY)).toBe('2027-03')
    expect(parseNumber('26,5')).toBe(26.5)
    expect(parseNumber('-1')).toBeNull()
    expect(parseNumber('1.000')).toBeNull()
  })
})

describe('metas', () => {
  it('mostra as metas do ano, do mês e a visão do ano', async () => {
    const user = userEvent.setup()
    mocked.fetchGoals.mockResolvedValue([
      goal(),
      month(),
      month({
        id: 'm2',
        period_start: '2027-02-01',
        title: 'Montar portfólio',
        achieved_on: TODAY,
      }),
    ])
    renderApp('/metas')
    const year = await screen.findByRole('region', { name: 'Metas de 2027' })
    expect(within(year).getByRole('link', { name: 'Conseguir um estágio' })).toBeInTheDocument()
    const march = screen.getByRole('region', { name: 'Março' })
    expect(within(march).getByRole('link', { name: 'Revisar currículo' })).toBeInTheDocument()
    const view = screen.getByRole('region', { name: 'O ano até aqui' })
    const february = within(view).getByRole('button', {
      name: /Fevereiro.*1 de 1.*Montar portfólio/,
    })
    await user.click(february)
    expect(
      within(screen.getByRole('region', { name: 'Fevereiro' })).getByRole('link'),
    ).toHaveTextContent('Montar portfólio')
    expect(mocked.fetchGoals).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Ver 2026' }))
    await waitFor(() => expect(mocked.fetchGoals).toHaveBeenCalledWith(2026))
  })

  it('marca uma meta de sim ou não', async () => {
    const user = userEvent.setup()
    mocked.fetchGoals.mockResolvedValue([month()])
    mocked.updateGoal.mockResolvedValue()
    renderApp('/metas')
    await user.click(await screen.findByRole('checkbox', { name: 'Alcancei: Revisar currículo' }))
    expect(mocked.updateGoal).toHaveBeenCalledWith('m1', { achieved_on: TODAY })
  })

  it('cria uma meta do mês ligada a um hábito', async () => {
    const user = userEvent.setup()
    mocked.fetchGoals.mockResolvedValue([goal()])
    mocked.createGoal.mockResolvedValue()
    vi.mocked(itemsApi).fetchItems.mockResolvedValue([
      { id: 'h1', kind: 'habito', title: 'Skincare' } as Item,
      { id: 't1', kind: 'tarefa', title: 'Tarefa' } as Item,
    ])
    renderApp('/metas')
    await user.click(await screen.findByRole('button', { name: 'Nova meta do mês' }))
    const dialog = screen.getByRole('dialog', { name: 'Nova meta do mês' })
    await user.type(within(dialog).getByLabelText('Meta'), 'Cuidar da pele')
    await user.selectOptions(within(dialog).getByLabelText(/Faz parte de/), 'g1')
    const source = within(dialog).getByLabelText('Quem acompanha o progresso')
    expect(within(source).queryByRole('option', { name: /Financeiro/ })).not.toBeInTheDocument()
    await user.selectOptions(source, 'Um hábito')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Escolha o hábito.')).toBeInTheDocument()
    expect(within(dialog).getByText(/Use um número inteiro/)).toBeInTheDocument()
    expect(within(dialog).queryByRole('option', { name: 'Tarefa' })).not.toBeInTheDocument()
    await user.selectOptions(within(dialog).getByLabelText('Hábito'), 'Skincare')
    await user.type(within(dialog).getByLabelText('Quantas vezes'), '20')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(mocked.createGoal).toHaveBeenCalledTimes(1))
    expect(mocked.createGoal.mock.calls[0]![0]).toEqual({
      title: 'Cuidar da pele',
      description: null,
      area: 'metas',
      period: 'mes',
      period_start: '2027-03-01',
      parent_id: 'g1',
      source: 'habito',
      target_value: 20,
      unit: null,
      habit_item_id: 'h1',
      financial_goal_id: null,
      achieved_on: null,
      position: 1,
    })
  })

  it('conta o hábito no período da meta', async () => {
    mocked.fetchGoals.mockResolvedValue([
      month({ source: 'habito', habit_item_id: 'h1', target_value: 20 }),
    ])
    mocked.fetchHabitCounts.mockResolvedValue({ m1: 13 })
    renderApp('/metas')
    expect(await screen.findByText('13 de 20 vezes')).toBeInTheDocument()
    expect(mocked.fetchHabitCounts).toHaveBeenCalledWith([
      { goalId: 'm1', habitId: 'h1', from: '2027-03-01', to: '2027-03-31' },
    ])
  })

  it('meta do Financeiro: com PIN fechado, não busca os valores', async () => {
    mocked.fetchGoals.mockResolvedValue([
      goal({ source: 'financeiro', financial_goal_id: 'f1', title: 'Montar a reserva' }),
    ])
    await setPin('user-1', '4826')
    lock()
    renderApp('/metas')
    expect(await screen.findByText(/Abra o Financeiro com seu PIN/)).toBeInTheDocument()
    expect(finance.fetchGoals).not.toHaveBeenCalled()
    expect(finance.fetchReserveMovements).not.toHaveBeenCalled()
  })

  it('meta do Financeiro: sem PIN, mostra o saldo', async () => {
    mocked.fetchGoals.mockResolvedValue([
      goal({ source: 'financeiro', financial_goal_id: 'f1', title: 'Montar a reserva' }),
    ])
    renderApp('/metas')
    expect(await screen.findByText('R$ 1.600,00 de R$ 4.000,00')).toBeInTheDocument()
  })

  it('avisa quando não carrega', async () => {
    mocked.fetchGoals.mockRejectedValue(new Error('x'))
    renderApp('/metas')
    expect(await screen.findByText(/Não deu para carregar suas metas/)).toBeInTheDocument()
  })
})

describe('meta', () => {
  it('registra um check-in com o total', async () => {
    const user = userEvent.setup()
    mocked.fetchGoals.mockResolvedValue([month({ target_value: 40, unit: 'horas' })])
    mocked.createCheckin.mockResolvedValue()
    renderApp('/metas/m1')
    await user.click(await screen.findByRole('button', { name: 'Registrar' }))
    expect(screen.getByText(/Conte quanto já fez/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Total até agora (horas)'), '26,5')
    await user.click(screen.getByRole('button', { name: 'Registrar' }))
    await waitFor(() => expect(mocked.createCheckin).toHaveBeenCalledTimes(1))
    expect(mocked.createCheckin.mock.calls[0]![0]).toEqual({
      goal_id: 'm1',
      checked_on: TODAY,
      value: 26.5,
      note: null,
    })
  })

  it('divide a meta do ano em metas do mês', async () => {
    const user = userEvent.setup()
    mocked.fetchGoals.mockResolvedValue([
      goal({ source: 'leitura', target_value: 12, unit: 'livros', area: 'biblioteca' }),
    ])
    mocked.createGoal.mockResolvedValue()
    renderApp('/metas/g1')
    await user.click(await screen.findByRole('button', { name: 'Adicionar mês' }))
    await user.type(screen.getByLabelText('Meta'), 'Ler um livro')
    await user.type(screen.getByLabelText('Quantos livros'), '1')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createGoal.mock.calls[0]![0]).toMatchObject({
        period: 'mes',
        period_start: '2027-03-01',
        parent_id: 'g1',
        source: 'leitura',
        target_value: 1,
        area: 'biblioteca',
      }),
    )
  })

  it('exclui depois de confirmar', async () => {
    const user = userEvent.setup()
    mocked.fetchGoals.mockResolvedValue([goal(), month({ parent_id: 'g1' })])
    mocked.deleteGoal.mockResolvedValue()
    const { router } = renderApp('/metas/g1')
    await user.click(await screen.findByRole('button', { name: 'Excluir meta' }))
    expect(screen.getByText(/As metas do mês continuam/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/metas'))
    expect(mocked.deleteGoal.mock.calls[0]![0]).toBe('g1')
  })

  it('meta que não existe', async () => {
    mocked.fetchGoalYear.mockResolvedValue(null)
    renderApp('/metas/nada')
    expect(await screen.findByText('Meta não encontrada')).toBeInTheDocument()
  })
})
