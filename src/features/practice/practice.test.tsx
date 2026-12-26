import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PracticeCourse, PracticeLog } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as studiesApi from '../studies/api'
import * as api from './api'

vi.mock('./api')
vi.mock('../studies/api')
vi.mock('../items/api')
vi.mock('../inbox/api')
const mocked = vi.mocked(api)

// Quarta-feira, 23/12/2026; a semana começa na segunda, 21/12.
const TODAY = '2026-12-23'

function course(overrides: Partial<PracticeCourse> = {}): PracticeCourse {
  return {
    id: 'c1',
    user_id: 'u',
    name: 'Inglês',
    kind: 'idioma',
    platform: 'Duolingo',
    color: '#E9DDF0',
    goal_unit: 'minutos',
    weekly_goal: 150,
    position: 0,
    archived_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

let seq = 0
function log(overrides: Partial<PracticeLog> = {}): PracticeLog {
  seq++
  return {
    id: `l${seq}`,
    user_id: 'u',
    course_id: 'c1',
    practiced_on: TODAY,
    minutes: null,
    lessons: null,
    note: null,
    created_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 23, 10, 0))
  mocked.fetchPracticeCourses.mockResolvedValue([])
  mocked.fetchPracticeLogs.mockResolvedValue([])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  vi.mocked(itemsApi).fetchCompletions.mockResolvedValue([])
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
  vi.mocked(studiesApi).fetchCourses.mockResolvedValue([])
  vi.mocked(studiesApi).fetchDeadlines.mockResolvedValue([])
})
afterEach(() => vi.useRealTimers())

describe('aba Cursos e inglês', () => {
  it('cria o primeiro curso com meta em tempo', async () => {
    const user = userEvent.setup()
    mocked.createPracticeCourse.mockResolvedValue(course())
    renderApp('/estudos?aba=cursos')

    await screen.findByText('Nenhum curso ou idioma por aqui ainda.')
    expect(mocked.fetchPracticeLogs).toHaveBeenCalledWith('2026-11-30')
    await user.click(screen.getByRole('button', { name: 'Novo curso' }))

    const dialog = screen.getByRole('dialog', { name: 'Novo curso' })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByLabelText('Nome')).toHaveFocus()
    expect(within(dialog).getByText('Dê um nome ao curso.')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Nome'), 'Inglês')
    await user.type(within(dialog).getByLabelText(/Onde estuda/), 'Duolingo')
    await user.type(within(dialog).getByLabelText('Tempo por semana'), '2h30')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(mocked.createPracticeCourse).toHaveBeenCalled())
    expect(mocked.createPracticeCourse.mock.calls[0][0]).toEqual({
      name: 'Inglês',
      kind: 'idioma',
      platform: 'Duolingo',
      color: '#E9DDF0',
      goal_unit: 'minutos',
      weekly_goal: 150,
      position: 0,
    })
    expect(await screen.findByText(/Curso criado/)).toBeInTheDocument()
  })

  it('meta em lições muda o campo', async () => {
    const user = userEvent.setup()
    mocked.createPracticeCourse.mockResolvedValue(course())
    renderApp('/estudos?aba=cursos')
    await user.click(await screen.findByRole('button', { name: 'Novo curso' }))
    const dialog = screen.getByRole('dialog', { name: 'Novo curso' })
    await user.type(within(dialog).getByLabelText('Nome'), 'Curso de UX')
    await user.selectOptions(within(dialog).getByLabelText('Tipo'), 'curso')
    await user.click(within(dialog).getByRole('radio', { name: 'Lições' }))
    await user.type(within(dialog).getByLabelText('Lições por semana'), '4')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createPracticeCourse).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'curso', goal_unit: 'licoes', weekly_goal: 4 }),
      ),
    )
  })

  it('mostra o progresso da semana e os dias com prática', async () => {
    mocked.fetchPracticeCourses.mockResolvedValue([course()])
    mocked.fetchPracticeLogs.mockResolvedValue([
      log({ minutes: 45, note: 'Unidade 4' }),
      log({ minutes: 30, practiced_on: '2026-12-21' }),
      log({ minutes: 60, practiced_on: '2026-12-14' }),
    ])
    renderApp('/estudos?aba=cursos')

    const card = await screen.findByRole('article', { name: 'Inglês' })
    expect(within(card).getByText('Idioma · Duolingo')).toBeInTheDocument()
    const bar = within(card).getByRole('progressbar', { name: '1h15 de 2h30' })
    expect(bar).toHaveAttribute('aria-valuenow', '50')
    expect(within(card).getByText('Faltam 1h15 · 5 dias até domingo')).toBeInTheDocument()
    const days = within(card).getByRole('list', { name: 'Dias com prática nesta semana' })
    expect(within(days).getByText('segunda: praticou')).toBeInTheDocument()
    expect(within(days).getByText('terça: sem prática')).toBeInTheDocument()
    expect(within(days).getByText('quarta: praticou')).toBeInTheDocument()

    const recent = screen.getByRole('region', { name: 'Últimas práticas' })
    expect(within(recent).getAllByRole('listitem')).toHaveLength(3)
    expect(within(recent).getByText('Unidade 4')).toBeInTheDocument()
  })

  it('registra uma prática pelo cartão e avisa quando bate a meta', async () => {
    const user = userEvent.setup()
    mocked.fetchPracticeCourses.mockResolvedValue([
      course({ id: 'c0', name: 'Espanhol' }),
      course({ weekly_goal: 60 }),
    ])
    mocked.fetchPracticeLogs.mockResolvedValue([log({ minutes: 30 })])
    mocked.createPracticeLog.mockImplementation(async (values) => log({ ...values }) as PracticeLog)
    renderApp('/estudos?aba=cursos')

    await user.click(await screen.findByRole('button', { name: 'Registrar prática de Inglês' }))
    const dialog = screen.getByRole('dialog', { name: 'Registrar prática' })
    expect(within(dialog).getByLabelText('Curso')).toHaveValue('c1')
    expect(within(dialog).getByLabelText('Tempo')).toHaveFocus()

    await user.click(within(dialog).getByRole('button', { name: 'Registrar' }))
    expect(within(dialog).getByText('Quanto tempo você praticou?')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: '30 min' }))
    expect(within(dialog).getByRole('button', { name: '30 min' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await user.type(within(dialog).getByLabelText(/O que você fez/), 'Podcast')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar' }))

    await waitFor(() =>
      expect(mocked.createPracticeLog).toHaveBeenCalledWith({
        id: expect.any(String),
        course_id: 'c1',
        practiced_on: TODAY,
        minutes: 30,
        lessons: null,
        note: 'Podcast',
      }),
    )
    expect(
      await screen.findByText('Meta da semana de Inglês batida. Que orgulho!'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('registro de curso em lições começa pelas lições', async () => {
    const user = userEvent.setup()
    mocked.fetchPracticeCourses.mockResolvedValue([
      course({ goal_unit: 'licoes', weekly_goal: 5, name: 'Curso de UX', kind: 'curso' }),
    ])
    mocked.createPracticeLog.mockImplementation(async (values) => log({ ...values }) as PracticeLog)
    renderApp('/estudos?aba=cursos')

    await user.click(await screen.findByRole('button', { name: 'Registrar prática' }))
    const dialog = screen.getByRole('dialog', { name: 'Registrar prática' })
    expect(within(dialog).getByLabelText('Lições')).toHaveFocus()
    await user.type(within(dialog).getByLabelText('Lições'), '2')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar' }))
    await waitFor(() =>
      expect(mocked.createPracticeLog).toHaveBeenCalledWith(
        expect.objectContaining({ lessons: 2, minutes: null }),
      ),
    )
    expect(await screen.findByText('Prática registrada.')).toBeInTheDocument()
  })

  it('exclui um registro', async () => {
    const user = userEvent.setup()
    mocked.fetchPracticeCourses.mockResolvedValue([course()])
    mocked.fetchPracticeLogs.mockResolvedValue([log({ id: 'x1', minutes: 20 })])
    mocked.deletePracticeLog.mockResolvedValue()
    renderApp('/estudos?aba=cursos')

    await user.click(
      await screen.findByRole('button', { name: 'Excluir registro de Inglês, hoje' }),
    )
    await waitFor(() => expect(mocked.deletePracticeLog).toHaveBeenCalledWith('x1'))
    expect(await screen.findByText('Registro excluído.')).toBeInTheDocument()
  })

  it('edita a meta do curso', async () => {
    const user = userEvent.setup()
    mocked.fetchPracticeCourses.mockResolvedValue([course()])
    mocked.updatePracticeCourse.mockResolvedValue()
    renderApp('/estudos?aba=cursos')

    await user.click(await screen.findByRole('button', { name: 'Editar Inglês' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar curso' })
    const goal = within(dialog).getByLabelText('Tempo por semana')
    expect(goal).toHaveValue('2h30')
    await user.clear(goal)
    await user.type(goal, '3h')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updatePracticeCourse).toHaveBeenCalledWith(
        'c1',
        expect.objectContaining({ weekly_goal: 180 }),
      ),
    )
  })
})

describe('visão geral', () => {
  it('mostra o progresso da semana dos cursos', async () => {
    mocked.fetchPracticeCourses.mockResolvedValue([
      course(),
      course({ id: 'c2', name: 'Curso de UX', goal_unit: 'licoes', weekly_goal: 2 }),
    ])
    mocked.fetchPracticeLogs.mockResolvedValue([
      log({ minutes: 50 }),
      log({ course_id: 'c2', lessons: 2 }),
    ])
    renderApp('/')

    const card = await screen.findByRole('region', { name: 'Cursos e inglês na semana' })
    expect(within(card).getByText('1 de 2 metas batidas')).toBeInTheDocument()
    expect(
      within(card).getByRole('progressbar', { name: 'Inglês: 50 min de 2h30' }),
    ).toHaveAttribute('aria-valuenow', '33')
    expect(
      within(card).getByRole('progressbar', { name: 'Curso de UX: 2 lições de 2 lições' }),
    ).toHaveAttribute('aria-valuenow', '100')
    expect(within(card).getByRole('link', { name: /Registrar prática/ })).toHaveAttribute(
      'href',
      '/estudos?aba=cursos',
    )
  })

  it('fica escondido sem cursos', async () => {
    renderApp('/')
    await screen.findByRole('region', { name: 'Hoje' })
    expect(screen.queryByRole('region', { name: 'Cursos e inglês na semana' })).toBeNull()
  })
})
