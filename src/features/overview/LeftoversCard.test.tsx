import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Item } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as practiceApi from '../practice/api'

vi.mock('../items/api')
vi.mock('../inbox/api')
vi.mock('../practice/api')
const items = vi.mocked(itemsApi)
const inbox = vi.mocked(inboxApi)

const TODAY = '2026-12-23'

let seq = 0
function item(overrides: Partial<Item> = {}): Item {
  seq++
  return {
    id: `i${seq}`,
    user_id: 'u',
    kind: 'tarefa',
    area: 'geral',
    title: `Item ${seq}`,
    notes: null,
    date: '2026-12-22',
    start_time: null,
    end_time: null,
    rrule: null,
    reminder_minutes: null,
    extra_reminder_minutes: null,
    is_priority: false,
    archived_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 23, 10, 0))
  inbox.fetchInbox.mockResolvedValue([])
  vi.mocked(practiceApi).fetchPracticeCourses.mockResolvedValue([])
  vi.mocked(practiceApi).fetchPracticeLogs.mockResolvedValue([])
  items.fetchCompletions.mockResolvedValue([])
  items.updateItem.mockImplementation(async (id, changes) => item({ id, ...changes } as Item))
})
afterEach(() => vi.useRealTimers())

const block = () => screen.findByRole('region', { name: 'Ficou para hoje?' })

describe('Ficou para hoje?', () => {
  it('mostra o que não foi feito, com gentileza e sem contar atraso', async () => {
    items.fetchItems.mockResolvedValue([
      item({ title: 'Lista de POO' }),
      item({ title: 'Simulado', date: '2026-12-18' }),
      item({ title: 'Feita', id: 'feita' }),
      item({ title: 'Aula', kind: 'evento' }),
    ])
    items.fetchCompletions.mockImplementation(async (range) =>
      range.to === '2026-12-22'
        ? [
            {
              id: 'c',
              user_id: 'u',
              item_id: 'feita',
              occurrence_date: '2026-12-22',
              completed_at: '',
            },
          ]
        : [],
    )
    renderApp('/')

    const region = await block()
    expect(region).toHaveTextContent('Tudo bem, amanhã é uma nova oportunidade.')
    const rows = await within(region).findAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining('Lista de POOera para ontem'),
      expect.stringContaining('Simuladoera para sexta'),
    ])
    expect(region).not.toHaveTextContent(/atras/i)
  })

  it('não aparece quando está tudo em dia', async () => {
    items.fetchItems.mockResolvedValue([item({ date: TODAY })])
    renderApp('/')
    await screen.findByRole('region', { name: 'Hoje' })
    expect(screen.queryByRole('region', { name: 'Ficou para hoje?' })).not.toBeInTheDocument()
  })

  it('fazer hoje, para a semana e arquivar', async () => {
    items.fetchItems.mockResolvedValue([
      item({ id: 'a', title: 'Lista de POO' }),
      item({ id: 'b', title: 'Simulado', start_time: '09:00:00' }),
      item({ id: 'c', title: 'Celular' }),
    ])
    const user = userEvent.setup()
    renderApp('/')
    const region = await block()
    const actions = (name: string) =>
      within(region).getByRole('group', { name: `O que fazer com ${name}` })

    await user.click(within(actions('Lista de POO')).getByRole('button', { name: 'Fazer hoje' }))
    expect(items.updateItem).toHaveBeenCalledWith('a', { date: TODAY })

    await user.click(within(actions('Simulado')).getByRole('button', { name: 'Para a semana' }))
    expect(items.updateItem).toHaveBeenCalledWith('b', {
      date: null,
      start_time: null,
      end_time: null,
      reminder_minutes: null,
    })

    await user.click(within(actions('Celular')).getByRole('button', { name: 'Arquivar' }))
    expect(items.updateItem).toHaveBeenCalledWith('c', { archived_at: expect.any(String) })
    await waitFor(() =>
      expect(screen.getByRole('status', { name: 'Avisos' })).toHaveTextContent(
        'Arquivado. Sem culpa.',
      ),
    )
  })

  it('fazer tudo hoje, marcar como feito e reagendar', async () => {
    items.fetchItems.mockResolvedValue([
      item({ id: 'a', title: 'Lista de POO' }),
      item({ id: 'b', title: 'Simulado' }),
    ])
    items.completeOccurrence.mockResolvedValue()
    const user = userEvent.setup()
    renderApp('/')
    const region = await block()

    await user.click(within(region).getByRole('checkbox', { name: 'Simulado: já fiz' }))
    expect(items.completeOccurrence).toHaveBeenCalledWith('b', '2026-12-22')

    await user.click(within(region).getByRole('button', { name: 'Fazer tudo hoje' }))
    expect(items.updateItem).toHaveBeenCalledWith('a', { date: TODAY })
    expect(items.updateItem).toHaveBeenCalledWith('b', { date: TODAY })
  })

  it('reagendar abre o item para escolher outro dia', async () => {
    items.fetchItems.mockResolvedValue([item({ title: 'Lista de POO' })])
    const user = userEvent.setup()
    renderApp('/')
    const region = await block()

    await user.click(within(region).getByRole('button', { name: 'Reagendar' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar item' })
    expect(within(dialog).getByLabelText(/^Dia/)).toHaveValue('2026-12-22')
  })
})
