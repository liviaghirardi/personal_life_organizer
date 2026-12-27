import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as api from './api'
import {
  moveInBoard,
  nextTask,
  parseTags,
  type ProjectWithTasks,
  summary,
  tagsError,
  taskProgress,
  type TaskWithItem,
} from './projects'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
const mocked = vi.mocked(api)

const TODAY = '2027-01-10'

const task = (overrides: Partial<TaskWithItem> = {}): TaskWithItem => ({
  id: 't1',
  user_id: 'u',
  project_id: 'p1',
  title: 'Ajustar login',
  done_on: null,
  item_id: null,
  position: 0,
  created_at: '',
  updated_at: '',
  items: null,
  ...overrides,
})

const project = (overrides: Partial<ProjectWithTasks> = {}): ProjectWithTasks => ({
  id: 'p1',
  user_id: 'u',
  name: 'LUNÉ',
  description: null,
  status: 'em_andamento',
  tags: [],
  target_date: null,
  completed_on: null,
  position: 0,
  created_at: '',
  updated_at: '',
  project_tasks: [],
  ...overrides,
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 10, 10, 0))
  mocked.fetchProjects.mockResolvedValue([])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  vi.mocked(itemsApi).fetchCompletions.mockResolvedValue([])
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
})
afterEach(() => vi.useRealTimers())

const column = (name: string) => screen.findByRole('region', { name })

describe('regras', () => {
  it('só chega a 100% quando não falta nada', () => {
    const done = Array.from({ length: 199 }, () => ({ done_on: TODAY }))
    expect(taskProgress([...done, { done_on: null }]).percent).toBe(99)
    expect(taskProgress(done).percent).toBe(100)
    expect(taskProgress([]).percent).toBe(0)
  })

  it('a próxima tarefa é a de data mais próxima, depois a ordem da lista', () => {
    const a = task({ id: 'a' })
    const b = task({ id: 'b', position: 1, items: { date: '2027-02-01' } })
    const c = task({ id: 'c', position: 2, items: { date: '2027-01-20' } })
    expect(nextTask([a, b, c])?.id).toBe('c')
    expect(nextTask([a, { ...b, done_on: TODAY }, { ...c, done_on: TODAY }])?.id).toBe('a')
    expect(nextTask([{ ...a, done_on: TODAY }])).toBeUndefined()
  })

  it('limpa os marcadores', () => {
    expect(parseTags(' Dev, #design,, dev ')).toEqual(['Dev', 'design'])
    expect(tagsError(Array.from({ length: 11 }, String))).toBeDefined()
    expect(tagsError(['a'.repeat(31)])).toBeDefined()
    expect(tagsError(['dev'])).toBeUndefined()
  })

  it('resume o mês', () => {
    const done = { status: 'concluido', completed_on: '2027-01-02' } as const
    expect(summary([project(), project(done)], TODAY)).toBe('1 em andamento · 1 concluído este mês')
    expect(summary([project({ ...done, completed_on: '2026-12-31' })], TODAY)).toBe('')
  })

  it('move no quadro, reordena e cuida da data de conclusão', () => {
    const board = ['a', 'b', 'c'].map((id, position) => project({ id, position }))
    const order = (list: ProjectWithTasks[]) =>
      [...list].sort((x, y) => x.position - y.position).map((p) => p.id)
    const base = { status: 'em_andamento', today: TODAY } as const
    expect(order(moveInBoard(board, { ...base, id: 'c', before: 'a' }))).toEqual(['c', 'a', 'b'])
    expect(order(moveInBoard(board, { ...base, id: 'a', before: null }))).toEqual(['b', 'c', 'a'])
    const done = moveInBoard(board, { id: 'a', status: 'concluido', before: null, today: TODAY })
    expect(done[0]).toMatchObject({ status: 'concluido', completed_on: TODAY, position: 0 })
    const back = moveInBoard(done, { ...base, id: 'a', before: null })
    expect(back[0]).toMatchObject({ completed_on: null, position: 2 })
  })
})

describe('quadro', () => {
  it('separa por situação e mostra progresso e próxima tarefa', async () => {
    mocked.fetchProjects.mockResolvedValue([
      project({ project_tasks: [task(), task({ id: 't2', title: 'Logo', done_on: TODAY })] }),
      project({ id: 'p2', name: 'Receitas', status: 'ideia' }),
    ])
    renderApp('/projetos')
    const doing = await column('Em andamento')
    expect(await within(doing).findByRole('link', { name: 'LUNÉ' })).toHaveAttribute(
      'href',
      '/projetos/p1',
    )
    expect(within(doing).getByRole('progressbar', { name: '1 de 2 tarefas' })).toHaveAttribute(
      'aria-valuenow',
      '50',
    )
    expect(within(doing).getByText('Próxima: Ajustar login')).toBeInTheDocument()
    const ideas = await column('Ideias')
    expect(within(ideas).getByRole('link', { name: 'Receitas' })).toBeInTheDocument()
    expect(within(ideas).queryByRole('progressbar')).not.toBeInTheDocument()
  })

  it('arrastar para outra coluna muda a situação', async () => {
    mocked.fetchProjects.mockResolvedValue([project()])
    mocked.moveProject.mockReturnValue(new Promise(() => {}))
    renderApp('/projetos')
    const card = (await screen.findByRole('link', { name: 'LUNÉ' })).closest('li')!
    const target = await column('Concluídos')
    fireEvent.dragStart(card, { dataTransfer: { setData: vi.fn() } })
    fireEvent.dragOver(target)
    fireEvent.drop(target)
    await waitFor(() =>
      expect(mocked.moveProject).toHaveBeenCalledWith({
        id: 'p1',
        status: 'concluido',
        before: null,
        today: TODAY,
      }),
    )
    expect(await within(target).findByRole('link', { name: 'LUNÉ' })).toBeInTheDocument()
    expect(within(target).getByText('Concluído em 10/01/2027')).toBeInTheDocument()
  })

  it('muda a situação pela lista e volta se falhar', async () => {
    const user = userEvent.setup()
    mocked.fetchProjects.mockResolvedValue([project()])
    mocked.moveProject.mockRejectedValue(new Error('x'))
    renderApp('/projetos')
    await user.selectOptions(await screen.findByLabelText('Situação de LUNÉ'), 'Pausado')
    expect(await screen.findByText(/Não deu para mover agora/)).toBeInTheDocument()
    expect(within(await column('Em andamento')).getByRole('link', { name: 'LUNÉ' })).toBeVisible()
  })

  it('cria no fim da coluna escolhida', async () => {
    const user = userEvent.setup()
    mocked.fetchProjects.mockResolvedValue([project({ status: 'pausado', position: 4 })])
    mocked.createProject.mockResolvedValue()
    renderApp('/projetos')
    await user.click(await screen.findByRole('button', { name: 'Adicionar em Pausados' }))
    const dialog = screen.getByRole('dialog', { name: 'Novo projeto' })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Dê um nome para o projeto.')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Nome'), 'Receitas')
    await user.type(within(dialog).getByLabelText(/Marcadores/), 'família, casa')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createProject).toHaveBeenCalledWith({
        name: 'Receitas',
        description: null,
        tags: ['família', 'casa'],
        target_date: null,
        status: 'pausado',
        completed_on: null,
        position: 5,
      }),
    )
  })

  it('avisa quando não carrega', async () => {
    mocked.fetchProjects.mockRejectedValue(new Error('x'))
    renderApp('/projetos')
    expect(await screen.findByText(/Não deu para carregar seus projetos/)).toBeInTheDocument()
  })
})

describe('projeto', () => {
  it('conclui e reabre tarefas', async () => {
    const user = userEvent.setup()
    mocked.fetchProjects.mockResolvedValue([
      project({ project_tasks: [task(), task({ id: 't2', title: 'Logo', done_on: TODAY })] }),
    ])
    mocked.setTaskDone.mockReturnValue(new Promise(() => {}))
    renderApp('/projetos/p1')
    await user.click(await screen.findByRole('checkbox', { name: 'Ajustar login' }))
    expect(mocked.setTaskDone).toHaveBeenCalledWith('t1', TODAY)
    expect(await screen.findByRole('progressbar', { name: '2 de 2 tarefas' })).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Logo' }))
    expect(mocked.setTaskDone).toHaveBeenCalledWith('t2', null)
  })

  it('adiciona tarefa com e sem data', async () => {
    const user = userEvent.setup()
    mocked.fetchProjects.mockResolvedValue([project()])
    mocked.createTask.mockResolvedValue()
    renderApp('/projetos/p1')
    const title = await screen.findByLabelText('Nova tarefa')
    await user.type(title, 'Publicar{Enter}')
    await waitFor(() =>
      expect(mocked.createTask).toHaveBeenCalledWith('p1', { title: 'Publicar', date: null }),
    )
    await waitFor(() => expect(title).toHaveValue(''))
    await user.type(title, 'Testar')
    fireEvent.change(screen.getByLabelText(/Data/), { target: { value: '2027-01-20' } })
    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(await screen.findByText('Tarefa na agenda.')).toBeInTheDocument()
    expect(mocked.createTask).toHaveBeenLastCalledWith('p1', {
      title: 'Testar',
      date: '2027-01-20',
    })
  })

  it('tirar a data da tarefa tira da agenda', async () => {
    const user = userEvent.setup()
    mocked.fetchProjects.mockResolvedValue([
      project({ project_tasks: [task({ item_id: 'i1', items: { date: '2027-01-20' } })] }),
    ])
    mocked.updateTask.mockResolvedValue()
    renderApp('/projetos/p1')
    expect(await screen.findByText('20/01/2027')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Editar Ajustar login' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar tarefa' })
    fireEvent.change(within(dialog).getByLabelText(/Data/), { target: { value: '' } })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateTask).toHaveBeenCalledWith('t1', { title: 'Ajustar login', date: null }),
    )
  })

  it('exclui depois de confirmar e volta ao quadro', async () => {
    const user = userEvent.setup()
    mocked.fetchProjects.mockResolvedValueOnce([project()]).mockResolvedValue([])
    mocked.deleteProject.mockResolvedValue()
    const { router } = renderApp('/projetos/p1')
    await user.click(await screen.findByRole('button', { name: 'Excluir projeto' }))
    expect(mocked.deleteProject).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/projetos'))
    expect(mocked.deleteProject).toHaveBeenCalledWith('p1')
  })

  it('projeto que não existe', async () => {
    renderApp('/projetos/nada')
    expect(await screen.findByText('Projeto não encontrado')).toBeInTheDocument()
  })
})
