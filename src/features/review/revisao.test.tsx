import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Item, WeeklyReview } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as practiceApi from '../practice/api'
import * as api from './api'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
vi.mock('../practice/api')
const mocked = vi.mocked(api)
const itemsMock = vi.mocked(itemsApi)

const item = (id: string, date: string, overrides: Partial<Item> = {}): Item => ({
  id,
  user_id: 'u',
  kind: 'tarefa',
  area: 'geral',
  title: id,
  notes: null,
  date,
  start_time: null,
  end_time: null,
  rrule: null,
  reminder_minutes: null,
  extra_reminder_minutes: null,
  is_priority: false,
  archived_at: null,
  created_at: '',
  updated_at: '',
  ...overrides,
})
const review = (overrides: Partial<WeeklyReview>): WeeklyReview => ({
  id: 'r',
  user_id: 'u',
  week_start: '2026-12-21',
  priorities: '',
  learnings: '',
  created_at: '',
  updated_at: '',
  ...overrides,
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  // Domingo, 27/12/2026.
  vi.setSystemTime(new Date(2026, 11, 27, 18, 0))
  mocked.fetchWeeklyReviews.mockResolvedValue([])
  mocked.fetchWeeklyReminder.mockResolvedValue(null)
  itemsMock.fetchItems.mockResolvedValue([
    item('Ler capítulo', '2026-12-22', { area: 'estudos' }),
    item('Pagar curso', '2026-12-25', { area: 'financeiro' }),
    item('Correr', '2026-12-21', { area: 'saude' }),
    item('Consulta', '2026-12-23', { kind: 'evento', area: 'saude' }),
  ])
  itemsMock.fetchCompletions.mockResolvedValue([
    { id: 'c', user_id: 'u', item_id: 'Correr', occurrence_date: '2026-12-21', completed_at: '' },
  ])
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
  vi.mocked(practiceApi).fetchPracticeCourses.mockResolvedValue([])
  vi.mocked(practiceApi).fetchPracticeLogs.mockResolvedValue([])
})
afterEach(() => vi.useRealTimers())

describe('revisão semanal', () => {
  it('mostra os números e o resumo por área', async () => {
    renderApp('/revisao')
    const numbers = await screen.findByRole('region', { name: 'Sua semana em números' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('21 a 27 de dezembro')
    expect(numbers).toHaveTextContent('concluída1')
    expect(numbers).toHaveTextContent('pendentes3')
    expect(numbers).toHaveTextContent('25%')
    const areas = screen.getByRole('region', { name: 'Por área' })
    expect(within(areas).getByText('Saúde: 1 de 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Próxima semana' })).toBeDisabled()
  })

  it('move os pendentes para a próxima semana, sem mexer nos compromissos', async () => {
    const user = userEvent.setup()
    itemsMock.updateItem.mockResolvedValue(item('x', '2026-12-29'))
    renderApp('/revisao')
    const pending = await screen.findByRole('region', { name: 'O que ficou pendente' })
    expect(within(pending).queryByText('Consulta')).not.toBeInTheDocument()
    expect(pending).toHaveTextContent('1 pendente é compromisso ou se repete')
    await user.click(
      within(pending).getByRole('button', { name: 'Mover tudo para a próxima semana' }),
    )
    await waitFor(() => expect(itemsMock.updateItem).toHaveBeenCalledTimes(2))
    expect(itemsMock.updateItem).toHaveBeenCalledWith('Ler capítulo', { date: '2026-12-29' })
    expect(itemsMock.updateItem).toHaveBeenCalledWith('Pagar curso', { date: '2027-01-01' })
    expect(await screen.findByText('2 itens foram para a próxima semana.')).toBeInTheDocument()
  })

  it('avisa quando parte não foi movida', async () => {
    const user = userEvent.setup()
    itemsMock.updateItem.mockImplementation((id) =>
      id === 'Pagar curso' ? Promise.reject(new Error('x')) : Promise.resolve(item(id, '')),
    )
    renderApp('/revisao')
    await user.click(await screen.findByRole('button', { name: /Mover tudo/ }))
    expect(await screen.findByText('1 de 2 não foram. Tente de novo.')).toBeInTheDocument()
  })

  it('salva aprendizados e prioridades, e mostra as da semana anterior', async () => {
    const user = userEvent.setup()
    mocked.fetchWeeklyReviews.mockResolvedValue([
      review({ id: 'antes', week_start: '2026-12-14', priorities: 'Estudar SQL' }),
      review({ learnings: 'Dormir cedo' }),
    ])
    renderApp('/revisao')
    const before = await screen.findByRole('region', {
      name: 'O que você escolheu para esta semana',
    })
    expect(before).toHaveTextContent('Estudar SQL')
    expect(screen.getByLabelText('Aprendizados da semana')).toHaveValue('Dormir cedo')
    await user.type(screen.getByLabelText('Prioridades da próxima semana'), 'Prova final ')
    await user.click(screen.getByRole('button', { name: 'Salvar revisão' }))
    await waitFor(() =>
      expect(mocked.saveWeeklyReview).toHaveBeenCalledWith({
        week_start: '2026-12-21',
        learnings: 'Dormir cedo',
        priorities: 'Prova final',
      }),
    )
    expect(await screen.findByText('Revisão guardada.')).toBeInTheDocument()
  })

  it('trocar de semana troca o texto do formulário', async () => {
    const user = userEvent.setup()
    mocked.fetchWeeklyReviews.mockImplementation((weeks) =>
      Promise.resolve(
        [
          review({ learnings: 'Desta' }),
          review({ id: 'b', week_start: '2026-12-14', learnings: 'Da outra' }),
        ].filter((r) => weeks.includes(r.week_start)),
      ),
    )
    renderApp('/revisao')
    expect(await screen.findByLabelText('Aprendizados da semana')).toHaveValue('Desta')
    await user.click(screen.getByRole('button', { name: 'Semana anterior' }))
    await waitFor(() =>
      expect(screen.getByLabelText('Aprendizados da semana')).toHaveValue('Da outra'),
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('14 a 20 de dezembro')
  })

  it('liga e desliga o lembrete de domingo', async () => {
    const user = userEvent.setup()
    renderApp('/revisao')
    const box = await screen.findByRole('checkbox', { name: 'Lembrar na agenda todo domingo' })
    mocked.fetchWeeklyReminder.mockResolvedValue({ item_id: 'i1' })
    await user.click(box)
    expect(mocked.enableWeeklyReminder).toHaveBeenCalledWith('2026-12-27')
    await waitFor(() => expect(box).toBeChecked())
    await waitFor(() => expect(box).toBeEnabled())
    await user.click(box)
    await waitFor(() => expect(mocked.disableWeeklyReminder).toHaveBeenCalledWith('i1'))
  })

  it('no domingo, a visão geral convida para a revisão', async () => {
    renderApp('/')
    expect(await screen.findByRole('link', { name: /Revisão da semana/ })).toHaveAttribute(
      'href',
      '/revisao',
    )
  })
})
