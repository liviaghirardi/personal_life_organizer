import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Item } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from './api'

vi.mock('./api')
vi.mock('../inbox/api')
const items = vi.mocked(itemsApi)
const inbox = vi.mocked(inboxApi)

const TODAY = '2026-12-23'

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: 'i1',
    user_id: 'u',
    kind: 'tarefa',
    area: 'geral',
    title: 'Pagar boleto',
    notes: null,
    date: TODAY,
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
  items.fetchCompletions.mockResolvedValue([])
  inbox.fetchInbox.mockResolvedValue([])
})
afterEach(() => vi.useRealTimers())

const dialog = () => screen.getByRole('dialog')

async function openNew() {
  const user = userEvent.setup()
  renderApp('/')
  await user.click(await screen.findByRole('button', { name: 'Novo item' }))
  return user
}

describe('editor de item', () => {
  it('cria um item com os dados do formulário', async () => {
    items.fetchItems.mockResolvedValue([])
    items.createItem.mockImplementation(async (values) => item({ ...values, id: 'novo' }) as Item)
    const user = await openNew()

    expect(dialog()).toHaveAccessibleName('Novo item')
    await user.type(within(dialog()).getByLabelText('Nome'), 'Estudar português')
    await user.selectOptions(within(dialog()).getByLabelText('Área'), 'estudos')
    await user.type(within(dialog()).getByLabelText(/Início/), '08:00')
    await user.selectOptions(within(dialog()).getByRole('combobox', { name: 'Lembrete' }), '30')
    await user.click(within(dialog()).getByRole('checkbox', { name: 'Prioridade do dia' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(items.createItem).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'tarefa',
        title: 'Estudar português',
        area: 'estudos',
        date: TODAY,
        start_time: '08:00',
        reminder_minutes: 30,
        is_priority: true,
      }),
    )
    expect(screen.getByRole('status', { name: 'Avisos' })).toHaveTextContent('Item criado.')
  })

  it('mostra o erro e leva o foco ao campo com problema', async () => {
    items.fetchItems.mockResolvedValue([])
    const user = await openNew()

    await user.click(within(dialog()).getByRole('button', { name: 'Salvar' }))

    const name = within(dialog()).getByLabelText('Nome')
    expect(name).toHaveFocus()
    expect(name).toHaveAccessibleDescription('Dê um nome para o item.')
    expect(items.createItem).not.toHaveBeenCalled()
  })

  it('mantém a janela aberta se o salvamento falhar', async () => {
    items.fetchItems.mockResolvedValue([])
    items.createItem.mockRejectedValue(new Error('offline'))
    const user = await openNew()

    await user.type(within(dialog()).getByLabelText('Nome'), 'Algo')
    await user.click(within(dialog()).getByRole('button', { name: 'Salvar' }))

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Não deu para salvar')
    expect(within(dialog()).getByLabelText('Nome')).toHaveValue('Algo')
  })

  it('abre um item pelo título e salva as mudanças', async () => {
    items.fetchItems.mockResolvedValue([item()])
    items.updateItem.mockImplementation(async (_id, changes) => item(changes as Partial<Item>))
    const user = userEvent.setup()
    renderApp('/')

    await user.click(
      await within(await screen.findByRole('region', { name: 'Hoje' })).findByRole('button', {
        name: 'Pagar boleto',
      }),
    )
    expect(dialog()).toHaveAccessibleName('Editar item')
    const name = within(dialog()).getByLabelText('Nome')
    expect(name).toHaveValue('Pagar boleto')
    await user.clear(name)
    await user.type(name, 'Pagar boleto da luz')
    await user.click(within(dialog()).getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(items.updateItem).toHaveBeenCalledWith(
      'i1',
      expect.objectContaining({ title: 'Pagar boleto da luz' }),
    )
  })

  it('exclui depois de confirmar, avisando das repetições', async () => {
    items.fetchItems.mockResolvedValue([item({ rrule: 'FREQ=DAILY', date: '2026-12-01' })])
    items.deleteItem.mockResolvedValue()
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Pagar boleto' }))
    expect(within(dialog()).getByText('Mudanças valem para todas as repetições.')).toBeVisible()
    await user.click(within(dialog()).getByRole('button', { name: 'Excluir' }))
    const confirm = within(dialog()).getByRole('group', { name: 'Confirmar exclusão' })
    expect(confirm).toHaveTextContent('Excluir este item e todas as repetições?')
    await user.click(within(confirm).getByRole('button', { name: 'Excluir' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(items.deleteItem).toHaveBeenCalledWith('i1')
  })

  it('fecha com Esc e devolve o foco a quem abriu', async () => {
    items.fetchItems.mockResolvedValue([])
    const user = await openNew()
    expect(within(dialog()).getByRole('radio', { name: 'Tarefa' })).toBeInTheDocument()

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Novo item' })).toHaveFocus()
  })
})
