import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { addDays } from '../../lib/dates'
import type { Book, FinancialGoal, GoalCheckin, Item } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as financeApi from '../finance/api'
import type { GoalWithCheckins } from '../goals/goals'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as libraryApi from '../library/api'
import { lock, setPin } from '../pin/pin'
import * as practiceApi from '../practice/api'
import {
  goalReachedOn,
  habitWindow,
  monthStars,
  starCounts,
  type StarSources,
  streakMilestones,
} from './achievements'
import * as api from './api'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
vi.mock('../library/api')
vi.mock('../finance/api')
vi.mock('../practice/api')
const mocked = vi.mocked(api)
const items = vi.mocked(itemsApi)

const TODAY = '2027-03-10'

const goal = (overrides: Partial<GoalWithCheckins> = {}) =>
  ({
    id: 'g1',
    title: 'Estudar 40 horas',
    period: 'mes',
    period_start: '2027-03-01',
    source: 'manual',
    target_value: null,
    habit_item_id: null,
    financial_goal_id: null,
    achieved_on: null,
    goal_checkins: [],
    ...overrides,
  }) as GoalWithCheckins

const book = (id: string, finished_on: string | null, status = 'lido') =>
  ({ id, title: `Livro ${id}`, status, finished_on }) as Book

const habit = {
  id: 'h1',
  kind: 'habito',
  title: 'Skincare',
  date: '2027-01-01',
  rrule: 'FREQ=DAILY',
} as Item

/** n dias seguidos a partir de uma data. */
const run = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i))

const sources = (overrides: Partial<StarSources> = {}): StarSources => ({
  goals: [],
  books: [],
  habits: [],
  habitDays: new Map(),
  finances: null,
  ...overrides,
})

describe('quando a meta foi alcançada', () => {
  const checkins = (...list: [string, number][]) =>
    list.map(([checked_on, value]) => ({ checked_on, value, created_at: '' }) as GoalCheckin)

  it('sim ou não: o dia marcado', () => {
    expect(goalReachedOn(goal({ achieved_on: TODAY }), sources())).toBe(TODAY)
    expect(goalReachedOn(goal(), sources())).toBeNull()
  })

  it('check-ins: o dia em que chegou ao total e ficou', () => {
    const g = (goal_checkins: GoalCheckin[]) => goal({ target_value: 40, goal_checkins })
    const up = checkins(['2027-03-08', 45], ['2027-03-05', 40], ['2027-03-01', 10])
    expect(goalReachedOn(g(up), sources())).toBe('2027-03-05')
    // Um total corrigido para baixo apaga a estrela.
    expect(goalReachedOn(g([...up, ...checkins(['2027-03-09', 30])]), sources())).toBeNull()
  })

  it('leitura e hábito: a vez que completou, dentro do período', () => {
    const books = [book('a', '2027-02-28'), book('b', '2027-03-07'), book('c', '2027-03-02')]
    expect(goalReachedOn(goal({ source: 'leitura', target_value: 2 }), sources({ books }))).toBe(
      '2027-03-07',
    )
    const habitDays = new Map([['h1', new Set(run('2027-02-27', 6))]])
    const g = goal({ source: 'habito', habit_item_id: 'h1', target_value: 3 })
    expect(goalReachedOn(g, sources({ habitDays }))).toBe('2027-03-03')
    expect(goalReachedOn({ ...g, target_value: 5 }, sources({ habitDays }))).toBeNull()
  })

  it('Financeiro: o aporte que completou; fechado, não aparece', () => {
    const g = goal({ source: 'financeiro', financial_goal_id: 'f1' })
    const goals = [{ id: 'f1', target_amount: 0.3, starting_amount: 0.1 } as FinancialGoal]
    const add = (occurred_on: string, amount: number, kind: 'entrada' | 'saida' = 'saida') => ({
      goal_id: 'f1',
      occurred_on,
      amount,
      kind,
    })
    const movements = [add('2027-03-04', 0.1), add('2027-03-02', 0.1)]
    expect(goalReachedOn(g, sources({ finances: { goals, movements } }))).toBe('2027-03-04')
    const taken = [...movements, add('2027-03-06', 0.1, 'entrada')]
    expect(goalReachedOn(g, sources({ finances: { goals, movements: taken } }))).toBeNull()
    expect(goalReachedOn(g, sources())).toBeNull()
  })
})

describe('sequências', () => {
  const window = habitWindow('2027-03', TODAY)

  it('marca 7 e 30 e recomeça depois de uma falha', () => {
    const days = new Set([...run('2027-01-20', 30), ...run('2027-03-01', 8)])
    expect(streakMilestones(habit, days, window)).toEqual([
      { date: '2027-01-26', length: 7 },
      { date: '2027-02-18', length: 30 },
      { date: '2027-03-07', length: 7 },
    ])
  })

  it('uma sequência mais antiga que o período buscado não cria estrela falsa', () => {
    const old = { ...habit, date: '2020-01-01' }
    const days = new Set(run('2020-01-01', 2700))
    const inMarch = streakMilestones(old, days, window).filter((m) => m.date >= '2027-03-01')
    expect(inMarch).toEqual([])
  })
})

describe('mês', () => {
  it('junta só o que é do mês, sem datas futuras', () => {
    const stars = monthStars(
      '2027-03',
      TODAY,
      sources({
        goals: [goal({ achieved_on: '2027-03-09' }), goal({ id: 'g2', achieved_on: '2027-02-09' })],
        books: [
          book('a', '2027-03-02'),
          book('b', '2027-03-20'),
          book('c', null),
          book('d', '2027-02-28'),
        ],
        habits: [habit],
        habitDays: new Map([['h1', new Set(run('2027-03-01', 7))]]),
      }),
    )
    expect(stars.map((s) => s.title)).toEqual([
      'Estudar 40 horas',
      'Skincare: 7 dias seguidos',
      'Livro a',
    ])
    expect(starCounts(stars)).toEqual(['1 meta alcançada', '1 livro lido', '1 sequência de hábito'])
  })

  it('hábito que não é diário conta vezes', () => {
    const weekly = { ...habit, rrule: 'FREQ=WEEKLY;BYDAY=FR' }
    const days = new Set(Array.from({ length: 7 }, (_, i) => addDays('2027-01-22', i * 7)))
    const [star] = monthStars(
      '2027-03',
      TODAY,
      sources({ habits: [weekly], habitDays: new Map([['h1', days]]) }),
    )
    expect(star).toMatchObject({ title: 'Skincare: 7 vezes seguidas', date: '2027-03-05' })
  })
})

describe('tela', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    localStorage.clear()
    lock()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2027, 2, 10, 10, 0))
    mocked.fetchAllGoals.mockResolvedValue([])
    mocked.fetchHabitDays.mockResolvedValue([])
    mocked.fetchFinancialMovements.mockResolvedValue([])
    vi.mocked(financeApi).fetchGoals.mockResolvedValue([])
    vi.mocked(libraryApi).fetchBooks.mockResolvedValue([])
    items.fetchItems.mockResolvedValue([])
    items.fetchCompletions.mockResolvedValue([])
    vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
    vi.mocked(practiceApi).fetchPracticeCourses.mockResolvedValue([])
    vi.mocked(practiceApi).fetchPracticeLogs.mockResolvedValue([])
  })
  afterEach(() => vi.useRealTimers())

  it('mostra a mensagem, o resumo e o mural, e muda de mês', async () => {
    const user = userEvent.setup()
    vi.mocked(libraryApi).fetchBooks.mockResolvedValue([
      { ...book('a', '2027-03-02'), reading_logs: [] },
    ])
    items.fetchItems.mockResolvedValue([habit])
    mocked.fetchHabitDays.mockResolvedValue(
      run('2027-03-01', 7).map((occurrence_date) => ({ item_id: 'h1', occurrence_date })),
    )
    renderApp('/metas/conquistas')
    expect(await screen.findByText('Olha só o quanto você avançou!')).toBeInTheDocument()
    expect(screen.getByText('1 livro lido · 1 sequência de hábito')).toBeInTheDocument()
    const wall = screen.getByRole('region', { name: 'Mural de conquistas' })
    expect(within(wall).getByRole('link', { name: /Livro a/ })).toHaveAttribute(
      'href',
      '/biblioteca/a',
    )
    expect(within(wall).getByRole('link', { name: /Skincare: 7 dias seguidos/ })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Próximo mês' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(await screen.findByText('Um mês mais quieto também conta.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'fevereiro de 2027' })).toBeInTheDocument()
  })

  it('com o PIN fechado, avisa e não busca o Financeiro', async () => {
    mocked.fetchAllGoals.mockResolvedValue([
      goal({ source: 'financeiro', financial_goal_id: 'f1' }),
    ])
    await setPin('user-1', '4826')
    lock()
    renderApp('/metas/conquistas')
    expect(await screen.findByText(/aparecem quando ele está aberto com seu PIN/)).toBeVisible()
    expect(mocked.fetchFinancialMovements).not.toHaveBeenCalled()
    expect(vi.mocked(financeApi).fetchGoals).not.toHaveBeenCalled()
  })

  it('avisa quando não carrega', async () => {
    mocked.fetchAllGoals.mockRejectedValue(new Error('x'))
    renderApp('/metas/conquistas')
    expect(await screen.findByText(/Não deu para carregar suas conquistas/)).toBeInTheDocument()
  })

  it('no começo do mês, a Visão geral convida para o resumo do anterior', async () => {
    vi.setSystemTime(new Date(2027, 2, 2, 10, 0))
    renderApp('/')
    expect(await screen.findByRole('link', { name: /Resumo de fevereiro/ })).toHaveAttribute(
      'href',
      '/metas/conquistas?mes=2027-02',
    )
  })

  it('depois dos primeiros dias, o convite some', async () => {
    renderApp('/')
    await waitFor(() => expect(items.fetchCompletions).toHaveBeenCalled())
    await screen.findAllByText(/feitos hoje/)
    expect(screen.queryByRole('link', { name: /Resumo de/ })).not.toBeInTheDocument()
  })
})
