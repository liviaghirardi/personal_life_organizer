import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Meal, ShoppingItem } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as healthApi from '../health/api'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as api from './api'

vi.mock('./api')
vi.mock('../health/api')
vi.mock('../items/api')
vi.mock('../inbox/api')
const mocked = vi.mocked(api)
const health = vi.mocked(healthApi)

const listItem = (overrides: Partial<ShoppingItem> = {}): ShoppingItem => ({
  id: 'l1',
  user_id: 'u',
  name: 'Leite',
  quantity: null,
  category: null,
  checked_at: null,
  skincare_product_id: null,
  source: 'avulso',
  meal_id: null,
  position: 0,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '',
  ...overrides,
})

const meal = (overrides: Partial<Meal> = {}): Meal => ({
  id: 'm1',
  user_id: 'u',
  name: 'Café da manhã',
  at_time: '07:30:00',
  notes: 'pão, ovos e café',
  created_at: '',
  updated_at: '',
  ...overrides,
})

/** Banco de mentira: marcar e desmarcar mudam o que as buscas devolvem. */
function fakeDb(initial: ShoppingItem[]) {
  let rows = [...initial]
  mocked.fetchPendingShopping.mockImplementation(async () => rows.filter((r) => !r.checked_at))
  mocked.fetchRecentlyChecked.mockImplementation(async () => rows.filter((r) => r.checked_at))
  mocked.setShoppingChecked.mockImplementation(async (id, checked) => {
    rows = rows.map((r) =>
      r.id === id ? { ...r, checked_at: checked ? '2026-12-30T10:00:00Z' : null } : r,
    )
  })
  mocked.deleteShoppingItem.mockImplementation(async (id) => {
    rows = rows.filter((r) => r.id !== id)
  })
  mocked.clearCheckedShopping.mockImplementation(async () => {
    rows = rows.filter((r) => !r.checked_at)
  })
  return () => rows
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 30, 10, 0))
  health.fetchMeals.mockResolvedValue([meal()])
  health.fetchDietSettings.mockResolvedValue(null)
  health.fetchMealChecks.mockResolvedValue([])
  health.fetchWaterDays.mockResolvedValue([])
  health.fetchWorkoutExercises.mockResolvedValue([])
  health.fetchWorkoutSets.mockResolvedValue([])
  health.fetchDoctors.mockResolvedValue([])
  health.fetchSkincareProducts.mockResolvedValue([])
  health.fetchSkincareSteps.mockResolvedValue([])
  health.fetchSkincareChecks.mockResolvedValue([])
  mocked.fetchPendingShopping.mockResolvedValue([])
  mocked.fetchRecentlyChecked.mockResolvedValue([])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  vi.mocked(itemsApi).fetchCompletions.mockResolvedValue([])
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
})
afterEach(() => vi.useRealTimers())

const pendingList = () => screen.findByRole('region', { name: 'Para comprar' })

describe('Lista de compras', () => {
  it('aparece no menu e começa vazia', async () => {
    renderApp('/compras')
    expect(await within(await pendingList()).findByText(/Nada pendente/)).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Lista de compras' }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('region', { name: 'Comprados' })).not.toBeInTheDocument()
  })

  it('adiciona um item avulso com quantidade', async () => {
    const user = userEvent.setup()
    mocked.createShoppingItem.mockResolvedValue(undefined as never)
    renderApp('/compras')
    await pendingList()
    const form = screen.getByRole('form', { name: 'Adicionar à lista' })

    await user.click(within(form).getByRole('button', { name: 'Adicionar' }))
    expect(within(form).getByText('Escreva o que precisa comprar.')).toBeInTheDocument()
    expect(mocked.createShoppingItem).not.toHaveBeenCalled()

    await user.type(within(form).getByLabelText('Item'), '  Pão  ')
    await user.type(within(form).getByLabelText('Quantidade (opcional)'), '2 pacotes')
    await user.click(within(form).getByRole('button', { name: 'Adicionar' }))
    await waitFor(() =>
      expect(mocked.createShoppingItem).toHaveBeenCalledWith({
        id: expect.any(String),
        name: 'Pão',
        quantity: '2 pacotes',
        source: 'avulso',
      }),
    )
    await waitFor(() => expect(within(form).getByLabelText('Item')).toHaveValue(''))
  })

  it('mostra de onde veio cada item', async () => {
    fakeDb([
      listItem({ id: 'a', name: 'Leite', quantity: '2 L' }),
      listItem({
        id: 'b',
        name: 'Protetor solar',
        source: 'skincare',
        skincare_product_id: 'p1',
        position: 1,
      }),
      listItem({ id: 'c', name: 'Ovos', source: 'dieta', meal_id: 'm1', position: 2 }),
      listItem({ id: 'd', name: 'Aveia', source: 'dieta', meal_id: null, position: 3 }),
    ])
    renderApp('/compras')
    const list = await pendingList()
    const rows = await within(list).findAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual([
      'Leite2 L',
      'Protetor solar, vem de Skincare',
      'Ovos, vem de Dieta · Café da manhã',
      'Aveia, vem de Dieta',
    ])
    expect(within(list).getByText('4 itens')).toBeInTheDocument()
  })

  it('marca como comprado, volta para a lista e limpa os comprados', async () => {
    const user = userEvent.setup()
    const rows = fakeDb([listItem({ id: 'a', name: 'Leite' }), listItem({ id: 'b', name: 'Pão' })])
    renderApp('/compras')
    const list = await pendingList()
    await user.click(await within(list).findByRole('checkbox', { name: 'Comprei Leite' }))

    const bought = await screen.findByRole('region', { name: 'Comprados' })
    expect(within(bought).getByText('Leite')).toBeInTheDocument()
    expect(within(list).queryByText('Leite')).not.toBeInTheDocument()
    expect(mocked.setShoppingChecked).toHaveBeenCalledWith('a', true)

    await user.click(within(bought).getByRole('button', { name: 'Voltar Leite para a lista' }))
    expect(await within(list).findByText('Leite')).toBeInTheDocument()
    expect(mocked.setShoppingChecked).toHaveBeenLastCalledWith('a', false)

    await user.click(within(list).getByRole('checkbox', { name: 'Comprei Pão' }))
    const again = await screen.findByRole('region', { name: 'Comprados' })
    await user.click(within(again).getByRole('button', { name: 'Limpar comprados' }))
    await user.click(within(again).getByRole('button', { name: 'Apagar' }))
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Comprados' })).not.toBeInTheDocument(),
    )
    expect(rows().map((r) => r.name)).toEqual(['Leite'])
  })

  it('se marcar falhar, o item volta para a lista', async () => {
    const user = userEvent.setup()
    fakeDb([listItem({ id: 'a', name: 'Leite' })])
    mocked.setShoppingChecked.mockRejectedValue(new Error('offline'))
    renderApp('/compras')
    const list = await pendingList()
    await user.click(await within(list).findByRole('checkbox', { name: 'Comprei Leite' }))
    expect(await screen.findByText('Não deu para marcar agora. Tente de novo.')).toBeInTheDocument()
    expect(within(list).getByText('Leite')).toBeInTheDocument()
  })

  it('tira um item da lista', async () => {
    const user = userEvent.setup()
    fakeDb([listItem({ id: 'a', name: 'Leite' })])
    renderApp('/compras')
    const list = await pendingList()
    await user.click(await within(list).findByRole('button', { name: 'Tirar Leite da lista' }))
    expect(mocked.deleteShoppingItem).toHaveBeenCalledWith('a')
    expect(await within(list).findByText(/Nada pendente/)).toBeInTheDocument()
  })
})

describe('Dieta → lista de compras', () => {
  it('manda os ingredientes escolhidos de uma refeição', async () => {
    const user = userEvent.setup()
    mocked.fetchPendingShopping.mockResolvedValue([listItem({ name: 'café' })])
    mocked.createShoppingItems.mockResolvedValue(1)
    renderApp('/saude')
    await user.click(
      await screen.findByRole('button', {
        name: 'Pôr ingredientes de Café da manhã na lista de compras',
      }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Comprar para Café da manhã' })
    expect(within(dialog).getByRole('checkbox', { name: 'Pão' })).toBeChecked()
    // Já está na lista: não manda de novo.
    expect(within(dialog).getByRole('checkbox', { name: /Café/ })).toBeDisabled()

    await user.click(within(dialog).getByRole('checkbox', { name: 'Pão' }))
    await user.click(within(dialog).getByRole('button', { name: 'Pôr na lista' }))
    await waitFor(() =>
      expect(mocked.createShoppingItems).toHaveBeenCalledWith([
        { name: 'Ovos', source: 'dieta', meal_id: 'm1', category: 'Alimentação' },
      ]),
    )
    expect(await screen.findByText('1 item na lista de compras.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('refeição sem descrição não mostra o botão', async () => {
    health.fetchMeals.mockResolvedValue([meal({ notes: null })])
    renderApp('/saude')
    await screen.findByText('Café da manhã')
    expect(screen.queryByRole('button', { name: /Pôr ingredientes/ })).not.toBeInTheDocument()
  })
})
