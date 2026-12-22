import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Item } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'

vi.mock('../items/api')
vi.mock('../inbox/api')
const items = vi.mocked(itemsApi)
const inbox = vi.mocked(inboxApi)

function habit(overrides: Partial<Item> = {}): Item {
  return {
    id: 'h1',
    user_id: 'u',
    kind: 'habito',
    area: 'saude',
    title: 'Beber água',
    notes: null,
    date: '2026-12-01',
    start_time: null,
    end_time: null,
    rrule: 'FREQ=DAILY',
    reminder_minutes: null,
    extra_reminder_minutes: null,
    is_priority: false,
    archived_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}
const completion = (item_id: string, occurrence_date: string) => ({
  id: `${item_id}-${occurrence_date}`,
  user_id: 'u',
  item_id,
  occurrence_date,
  completed_at: '',
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  // Quarta-feira, 23/12/2026.
  vi.setSystemTime(new Date(2026, 11, 23, 10, 0))
  inbox.fetchInbox.mockResolvedValue([])
  items.fetchItems.mockImplementation(async (filter = {}) => {
    const all = [
      habit(),
      habit({ id: 'h2', title: 'Treino', rrule: 'FREQ=WEEKLY;BYDAY=MO,WE,FR' }),
      habit({ id: 'h3', title: 'Meditar', archived_at: '2026-12-10T00:00:00Z' }),
    ]
    return filter.includeArchived ? all : all.filter((i) => !i.archived_at)
  })
  items.fetchCompletions.mockResolvedValue([
    completion('h1', '2026-12-21'),
    completion('h1', '2026-12-22'),
    completion('h2', '2026-12-21'),
  ])
})
afterEach(() => vi.useRealTimers())

const week = () => screen.getByRole('region', { name: 'Hábitos da semana' })

describe('tela de hábitos', () => {
  it('mostra a grade da semana com sequência e taxa', async () => {
    renderApp('/habitos')
    await screen.findByRole('button', { name: 'Beber água' })

    expect(week()).toHaveTextContent('21 a 27 de dezembro · 60% cumpridos, sem pressa')
    const water = screen.getByRole('button', { name: 'Beber água' }).closest('li')!
    expect(within(water).getByText(/Sequência: 2 dias/)).toBeInTheDocument()
    expect(
      within(water).getByRole('checkbox', { name: 'Beber água, segunda, 21 de dezembro' }),
    ).toBeChecked()
    expect(
      within(water).getByRole('checkbox', { name: 'Beber água, quarta, 23 de dezembro (hoje)' }),
    ).not.toBeChecked()
    expect(
      within(water).getByRole('img', { name: /quinta, 24 de dezembro: ainda não chegou/ }),
    ).toBeInTheDocument()

    // Treino só tem segunda, quarta e sexta.
    const gym = screen.getByRole('button', { name: 'Treino' }).closest('li')!
    expect(within(gym).getAllByRole('checkbox')).toHaveLength(2)
    expect(within(gym).getByText(/Esta semana: 1 de 2/)).toBeInTheDocument()
  })

  it('marca e desmarca o dia', async () => {
    items.completeOccurrence.mockImplementation(async (itemId, date) => {
      const current = await itemsApi.fetchCompletions({ from: '', to: '' })
      items.fetchCompletions.mockResolvedValue([...current, completion(itemId, date)])
    })
    items.uncompleteOccurrence.mockResolvedValue()
    const user = userEvent.setup()
    renderApp('/habitos')

    const today = await screen.findByRole('checkbox', {
      name: 'Beber água, quarta, 23 de dezembro (hoje)',
    })
    await user.click(today)
    expect(items.completeOccurrence).toHaveBeenCalledWith('h1', '2026-12-23')
    await waitFor(() => expect(today).toBeChecked())

    await user.click(screen.getByRole('checkbox', { name: 'Beber água, segunda, 21 de dezembro' }))
    expect(items.uncompleteOccurrence).toHaveBeenCalledWith('h1', '2026-12-21')
  })

  it('cria um hábito já repetindo todo dia', async () => {
    items.createItem.mockImplementation(async (v) => habit({ ...v, id: 'novo' }) as Item)
    const user = userEvent.setup()
    renderApp('/habitos')

    await user.click(await screen.findByRole('button', { name: 'Novo hábito' }))
    const dialog = screen.getByRole('dialog', { name: 'Novo item' })
    expect(within(dialog).getByRole('radio', { name: 'Hábito' })).toBeChecked()
    await user.type(within(dialog).getByLabelText('Nome'), 'Ler 10 páginas')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))

    await waitFor(() =>
      expect(items.createItem).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'habito',
          title: 'Ler 10 páginas',
          rrule: 'FREQ=DAILY',
          date: '2026-12-23',
        }),
      ),
    )
  })

  it('arquiva pelo editor e reativa na lista de arquivados', async () => {
    items.updateItem.mockImplementation(async (id, changes) => habit({ id, ...changes } as Item))
    const user = userEvent.setup()
    renderApp('/habitos')

    await user.click(await screen.findByRole('button', { name: 'Treino' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Arquivar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(items.updateItem).toHaveBeenCalledWith(
      'h2',
      expect.objectContaining({ archived_at: expect.any(String) }),
    )
    expect(screen.getByRole('status', { name: 'Avisos' })).toHaveTextContent('Hábito arquivado.')

    await user.click(screen.getByText(/Arquivados/))
    await user.click(screen.getByRole('button', { name: 'Reativar Meditar' }))
    expect(items.updateItem).toHaveBeenCalledWith('h3', { archived_at: null })
  })

  it('convida a criar o primeiro hábito quando não há nenhum', async () => {
    items.fetchItems.mockResolvedValue([])
    renderApp('/habitos')
    expect(
      await screen.findByRole('button', { name: 'Criar o primeiro hábito' }),
    ).toBeInTheDocument()
  })
})
