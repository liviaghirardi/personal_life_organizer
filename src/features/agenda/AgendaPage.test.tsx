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

let seq = 0
function item(overrides: Partial<Item> = {}): Item {
  seq++
  return {
    id: `i${seq}`,
    user_id: 'u',
    kind: 'evento',
    area: 'geral',
    title: `Item ${seq}`,
    notes: null,
    date: '2026-12-23',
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
  // Quarta-feira, 23/12/2026, 10h.
  vi.setSystemTime(new Date(2026, 11, 23, 10, 0))
  items.fetchCompletions.mockResolvedValue([])
  inbox.fetchInbox.mockResolvedValue([])
})
afterEach(() => vi.useRealTimers())

const day = (name: RegExp) => screen.getByRole('region', { name })

describe('agenda semanal', () => {
  it('mostra a semana com os itens em cada dia e destaca hoje', async () => {
    items.fetchItems.mockResolvedValue([
      item({
        title: 'Faculdade',
        area: 'estudos',
        rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH',
        date: '2026-12-01',
        start_time: '19:00:00',
        end_time: '21:45:00',
      }),
      item({ title: 'Dentista', date: '2026-12-24', start_time: '08:30:00' }),
      item({ title: 'Mensalidade', date: '2026-12-25', kind: 'tarefa' }),
      item({ title: 'Ligar para o banco', date: null, kind: 'tarefa' }),
    ])
    renderApp('/agenda')

    expect(
      await screen.findByRole('heading', { level: 1, name: '21 a 27 de dezembro' }),
    ).toBeInTheDocument()
    const today = await screen.findByRole('region', { name: /quarta, 23 de dezembro \(hoje\)/ })
    expect(
      within(today).getByRole('button', { name: 'Faculdade, 19:00 a 21:45, Estudos, repete' }),
    ).toBeInTheDocument()
    expect(within(day(/^quinta/)).getByRole('button', { name: /Dentista, 08:30/ })).toBeVisible()
    expect(within(day(/^sexta/)).getByRole('list', { name: 'Dia todo' })).toHaveTextContent(
      'Mensalidade',
    )
    expect(within(day(/^domingo/)).queryAllByRole('button')).toHaveLength(0)

    const routine = screen.getByRole('region', { name: 'Rotina da semana' })
    expect(routine).toHaveTextContent('Faculdade')
    expect(screen.getByRole('region', { name: 'Sem dia definido' })).toHaveTextContent(
      'Ligar para o banco',
    )
  })

  it('navega entre semanas e volta para hoje', async () => {
    items.fetchItems.mockResolvedValue([item({ title: 'Ceia', date: '2026-12-31' })])
    const user = userEvent.setup()
    const { router } = renderApp('/agenda')
    await screen.findByRole('heading', { level: 1, name: '21 a 27 de dezembro' })

    await user.click(screen.getByRole('button', { name: 'Próxima semana' }))
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: '28 de dezembro de 2026 a 3 de janeiro de 2027',
      }),
    ).toBeInTheDocument()
    expect(router.state.location.search).toBe('?semana=2026-12-28')
    expect(await screen.findByRole('button', { name: 'Ceia' })).toBeInTheDocument()
    expect(screen.queryByText(/\(hoje\)/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Semana anterior' }))
    await user.click(screen.getByRole('button', { name: 'Semana anterior' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: '14 a 20 de dezembro' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Hoje' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: '21 a 27 de dezembro' }),
    ).toBeInTheDocument()
    expect(router.state.location.search).toBe('')
  })

  it('abre a semana do endereço', async () => {
    items.fetchItems.mockResolvedValue([])
    renderApp('/agenda?semana=2027-01-06')
    expect(
      await screen.findByRole('heading', { level: 1, name: '4 a 10 de janeiro de 2027' }),
    ).toBeInTheDocument()
  })

  it('clicar no item abre os detalhes no editor', async () => {
    items.fetchItems.mockResolvedValue([
      item({ title: 'Dentista', date: '2026-12-24', start_time: '08:30:00' }),
    ])
    const user = userEvent.setup()
    renderApp('/agenda')

    await user.click(await screen.findByRole('button', { name: /^Dentista/ }))
    const dialog = screen.getByRole('dialog', { name: 'Editar item' })
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('Dentista')
    expect(within(dialog).getByLabelText('Dia')).toHaveValue('2026-12-24')
  })

  it('"Novo" já vem com o dia de hoje', async () => {
    items.fetchItems.mockResolvedValue([])
    const user = userEvent.setup()
    renderApp('/agenda')

    await user.click(await screen.findByRole('button', { name: 'Novo' }))
    const dialog = screen.getByRole('dialog', { name: 'Novo item' })
    expect(within(dialog).getByLabelText(/^Dia/)).toHaveValue('2026-12-23')
  })

  it('oferece tentar de novo quando falha', async () => {
    items.fetchItems.mockRejectedValueOnce(new Error('offline')).mockResolvedValue([])
    const user = userEvent.setup()
    renderApp('/agenda')

    await user.click(await screen.findByRole('button', { name: 'Tentar de novo' }))
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: '21 a 27 de dezembro' })).toBeVisible(),
    )
    expect(screen.queryByText(/Não deu para carregar/)).not.toBeInTheDocument()
  })
})
