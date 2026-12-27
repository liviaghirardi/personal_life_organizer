import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Goal, ReadingLog } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as api from './api'
import {
  type BookWithLogs,
  defaultUnit,
  finishedIn,
  goalMessage,
  parseProgress,
  readingProgress,
  retitle,
  shelf,
} from './library'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
const mocked = vi.mocked(api)

const TODAY = '2027-01-10'

const log = (overrides: Partial<ReadingLog> = {}): ReadingLog => ({
  id: 'l1',
  user_id: 'u',
  book_id: 'b1',
  read_on: '2027-01-05',
  page: null,
  percent: null,
  note: null,
  created_at: '2027-01-05T10:00:00Z',
  updated_at: '',
  ...overrides,
})

const book = (overrides: Partial<BookWithLogs> = {}): BookWithLogs => ({
  id: 'b1',
  user_id: 'u',
  title: 'Dom Casmurro',
  author: 'Machado de Assis',
  status: 'lendo',
  total_pages: 256,
  color: '#E7C7CE',
  rating: null,
  notes: null,
  started_on: '2027-01-02',
  finished_on: null,
  created_at: '2027-01-01T10:00:00Z',
  updated_at: '',
  reading_logs: [],
  ...overrides,
})

const goal = { id: 'g1', title: 'Ler 12 livros', target_value: 12 } as Goal

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 10, 10, 0))
  mocked.fetchBooks.mockResolvedValue([])
  mocked.fetchBookGoal.mockResolvedValue(null)
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  vi.mocked(itemsApi).fetchCompletions.mockResolvedValue([])
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
})
afterEach(() => vi.useRealTimers())

const region = (name: string | RegExp) => screen.findByRole('region', { name })

describe('regras', () => {
  it('o progresso é o do último dia, ignorando registros só com anotação', () => {
    const logs = [
      log({ page: 142, read_on: '2027-01-08' }),
      log({ page: 200, read_on: '2027-01-03' }),
      log({ note: 'x', read_on: '2027-01-09' }),
    ]
    expect(readingProgress(book({ reading_logs: logs }))).toEqual({ percent: 55, page: 142 })
    expect(readingProgress(book({ reading_logs: logs, total_pages: null }))).toEqual({
      percent: null,
      page: 142,
    })
    expect(readingProgress(book({ reading_logs: [log({ percent: 99.9 })] })).percent).toBe(99)
    expect(readingProgress(book())).toEqual({ percent: 0, page: null })
  })

  it('no mesmo dia vale o registro feito por último', () => {
    const logs = [log({ page: 10 }), log({ page: 20, created_at: '2027-01-05T22:00:00Z' })]
    expect(readingProgress(book({ reading_logs: logs })).page).toBe(20)
  })

  it('confere página e porcentagem', () => {
    expect(parseProgress('142', 'page', 256)).toEqual({ value: 142 })
    expect(parseProgress('300', 'page', 256)).toHaveProperty('error')
    expect(parseProgress('300', 'page', null)).toEqual({ value: 300 })
    expect(parseProgress('1,5', 'page', null)).toHaveProperty('error')
    expect(parseProgress('55,5%', 'percent', null)).toEqual({ value: 55.5 })
    expect(parseProgress('101', 'percent', null)).toHaveProperty('error')
    expect(parseProgress('-1', 'percent', null)).toHaveProperty('error')
  })

  it('sugere o jeito de acompanhar usado por último', () => {
    expect(defaultUnit(book())).toBe('page')
    expect(defaultUnit(book({ total_pages: null }))).toBe('percent')
    expect(defaultUnit(book({ reading_logs: [log({ percent: 5 })] }))).toBe('percent')
  })

  it('lidos: último terminado antes, sem data no fim; só o ano conta', () => {
    const read = (id: string, finished_on: string | null) =>
      book({ id, status: 'lido', finished_on })
    const list = [read('a', '2026-12-31'), read('b', null), read('c', '2027-01-09')]
    expect(shelf(list, 'lido').map((b) => b.id)).toEqual(['c', 'a', 'b'])
    expect(finishedIn(list, 2027).map((b) => b.id)).toEqual(['c'])
  })

  it('mensagem e título da meta', () => {
    expect(goalMessage(11, 12)).toMatch(/^Falta 1 livro\./)
    expect(goalMessage(9, 12)).toMatch(/^Faltam 3 livros\./)
    expect(goalMessage(13, 12)).toMatch(/alcançada/)
    expect(retitle(goal, 1)).toBe('Ler 1 livro')
    expect(retitle({ title: 'Ler mais em 2027' }, 20)).toBe('Ler mais em 2027')
  })
})

describe('biblioteca', () => {
  it('mostra as três estantes, o progresso e a meta', async () => {
    mocked.fetchBooks.mockResolvedValue([
      book({ reading_logs: [log({ page: 142 })] }),
      book({
        id: 'b2',
        title: 'Vidas Secas',
        status: 'lido',
        finished_on: '2027-01-04',
        rating: 4,
      }),
      book({ id: 'b3', title: 'Iracema', status: 'quero_ler' }),
    ])
    mocked.fetchBookGoal.mockResolvedValue(goal)
    renderApp('/biblioteca')
    const reading = await region('Lendo agora')
    expect(within(reading).getByRole('link', { name: 'Dom Casmurro' })).toBeInTheDocument()
    expect(within(reading).getByRole('progressbar', { name: 'Página 142' })).toHaveAttribute(
      'aria-valuenow',
      '55',
    )
    const read = await region(/^Lidos/)
    expect(within(read).getByRole('link', { name: /Vidas Secas/ })).toBeInTheDocument()
    expect(within(read).getByRole('img', { name: 'Nota 4 de 5' })).toBeInTheDocument()
    expect(within(await region(/^Quero ler/)).getByRole('link')).toHaveAccessibleName(/Iracema/)
    const goalCard = await region('Meta de 2027')
    expect(await within(goalCard).findByText('de 12 livros')).toBeInTheDocument()
    expect(within(goalCard).getByText(/Faltam 11 livros/)).toBeInTheDocument()
    expect(mocked.fetchBookGoal).toHaveBeenCalledWith(2027)
  })

  it('adiciona um livro já lido, com nota', async () => {
    const user = userEvent.setup()
    mocked.createBook.mockResolvedValue()
    renderApp('/biblioteca')
    await user.click(await screen.findByRole('button', { name: 'Adicionar livro' }))
    const dialog = screen.getByRole('dialog', { name: 'Adicionar livro' })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Qual é o livro?')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Título'), 'Iracema')
    await user.selectOptions(within(dialog).getByLabelText('Estante'), 'Lido')
    fireEvent.change(within(dialog).getByLabelText(/Comecei em/), {
      target: { value: '2027-01-08' },
    })
    fireEvent.change(within(dialog).getByLabelText(/Terminei em/), {
      target: { value: '2027-01-07' },
    })
    await user.click(within(dialog).getByRole('radio', { name: '3 estrelas' }))
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText(/O término fica antes do começo/)).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText(/Terminei em/), {
      target: { value: '2027-01-09' },
    })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(mocked.createBook).toHaveBeenCalledTimes(1))
    expect(mocked.createBook.mock.calls[0]![0]).toEqual({
      title: 'Iracema',
      author: null,
      total_pages: null,
      status: 'lido',
      started_on: '2027-01-08',
      finished_on: '2027-01-09',
      rating: 3,
      color: '#E7C7CE',
      notes: null,
    })
  })

  it('voltar um livro lido para quero ler limpa datas e nota', async () => {
    const user = userEvent.setup()
    mocked.fetchBooks.mockResolvedValue([
      book({ status: 'lido', finished_on: '2027-01-04', rating: 4 }),
    ])
    mocked.updateBook.mockResolvedValue()
    renderApp('/biblioteca/b1')
    await user.click(await screen.findByRole('button', { name: 'Editar' }))
    await user.selectOptions(screen.getByLabelText('Estante'), 'Quero ler')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateBook).toHaveBeenCalledWith(
        'b1',
        expect.objectContaining({
          status: 'quero_ler',
          started_on: null,
          finished_on: null,
          rating: null,
        }),
      ),
    )
  })

  it('registra a leitura por página', async () => {
    const user = userEvent.setup()
    mocked.fetchBooks.mockResolvedValue([book()])
    mocked.createLog.mockResolvedValue()
    renderApp('/biblioteca')
    await user.click(await screen.findByRole('button', { name: 'Registrar leitura' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText(/Conte até onde leu/)).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Parei na página'), '142')
    await user.type(within(dialog).getByLabelText(/Anotação/), 'Olhos de ressaca')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(mocked.createLog.mock.calls[0]![0]).toEqual({
      book_id: 'b1',
      read_on: TODAY,
      page: 142,
      percent: null,
      note: 'Olhos de ressaca',
    })
  })

  it('chegar a 100% convida a terminar o livro', async () => {
    const user = userEvent.setup()
    mocked.fetchBooks.mockResolvedValue([book()])
    mocked.createLog.mockResolvedValue()
    mocked.updateBook.mockResolvedValue()
    renderApp('/biblioteca')
    await user.click(await screen.findByRole('button', { name: 'Registrar leitura' }))
    await user.click(screen.getByRole('radio', { name: 'Porcentagem' }))
    await user.type(screen.getByLabelText('Li até (%)'), '100')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    const finish = await screen.findByRole('dialog', { name: 'Terminei Dom Casmurro' })
    await user.click(within(finish).getByRole('radio', { name: '5 estrelas' }))
    await user.click(within(finish).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateBook).toHaveBeenCalledWith('b1', {
        status: 'lido',
        finished_on: TODAY,
        rating: 5,
      }),
    )
  })

  it('define a meta do ano', async () => {
    const user = userEvent.setup()
    mocked.saveBookGoal.mockResolvedValue()
    renderApp('/biblioteca')
    await user.click(await screen.findByRole('button', { name: 'Definir meta' }))
    await user.type(screen.getByLabelText('Quantos livros'), '0')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(screen.getByText(/Use um número inteiro/)).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Quantos livros'))
    await user.type(screen.getByLabelText('Quantos livros'), '12')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.saveBookGoal.mock.calls[0]![0]).toEqual({ year: 2027, target: 12, goal: null }),
    )
  })

  it('avisa quando os livros não carregam', async () => {
    mocked.fetchBooks.mockRejectedValue(new Error('x'))
    renderApp('/biblioteca')
    expect(await screen.findByText(/Não deu para carregar seus livros/)).toBeInTheDocument()
  })
})

describe('livro', () => {
  it('começa a ler', async () => {
    const user = userEvent.setup()
    mocked.fetchBooks.mockResolvedValue([book({ status: 'quero_ler', started_on: null })])
    mocked.updateBook.mockResolvedValue()
    renderApp('/biblioteca/b1')
    await user.click(await screen.findByRole('button', { name: 'Começar a ler' }))
    expect(mocked.updateBook).toHaveBeenCalledWith('b1', { status: 'lendo', started_on: TODAY })
  })

  it('lista as anotações e exclui uma depois de confirmar', async () => {
    const user = userEvent.setup()
    mocked.fetchBooks.mockResolvedValue([
      book({ reading_logs: [log({ percent: 12.5, note: 'Capítulo lindo' })] }),
    ])
    mocked.deleteLog.mockResolvedValue()
    renderApp('/biblioteca/b1')
    expect(await screen.findByText('Capítulo lindo')).toBeInTheDocument()
    expect(screen.getByText('05/01/2027 · 12,5%')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Excluir registro de 05/01/2027' }))
    expect(mocked.deleteLog).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Excluir' }))
    expect(mocked.deleteLog.mock.calls[0]![0]).toBe('l1')
  })

  it('exclui o livro e volta à biblioteca', async () => {
    const user = userEvent.setup()
    mocked.fetchBooks.mockResolvedValueOnce([book()]).mockResolvedValue([])
    mocked.deleteBook.mockResolvedValue()
    const { router } = renderApp('/biblioteca/b1')
    await user.click(await screen.findByRole('button', { name: 'Excluir livro' }))
    await user.click(screen.getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/biblioteca'))
  })

  it('livro que não existe', async () => {
    renderApp('/biblioteca/nada')
    expect(await screen.findByText('Livro não encontrado')).toBeInTheDocument()
  })
})
