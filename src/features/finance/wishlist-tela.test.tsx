import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { FinancialGoal, WishlistItem } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as api from './api'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
const mocked = vi.mocked(api)

// Quarta-feira, 23/12/2026.
const TODAY = '2026-12-23'

const wish = (overrides: Partial<WishlistItem> = {}): WishlistItem => ({
  id: 'w1',
  user_id: 'u',
  name: 'Tênis de corrida',
  price: 400,
  url: 'https://www.loja.com.br/tenis',
  priority: 'alta',
  saved_amount: 100,
  goal_id: null,
  notes: null,
  position: 0,
  purchased_at: null,
  transaction_id: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '',
  ...overrides,
})

const goal = (overrides: Partial<FinancialGoal> = {}): FinancialGoal => ({
  id: 'g1',
  user_id: 'u',
  name: 'Notebook novo',
  target_amount: 5000,
  target_date: null,
  starting_amount: 2000,
  color: '#F0E4BD',
  position: 0,
  achieved_at: null,
  archived_at: null,
  created_at: '',
  updated_at: '',
  ...overrides,
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 23, 10, 0))
  mocked.fetchTransactions.mockResolvedValue([])
  mocked.fetchBills.mockResolvedValue([])
  mocked.fetchBillPayments.mockResolvedValue([])
  mocked.fetchBillPlans.mockResolvedValue([])
  mocked.fetchAccounts.mockResolvedValue([])
  mocked.fetchAccountBalances.mockResolvedValue([])
  mocked.fetchTransfers.mockResolvedValue([])
  mocked.fetchCards.mockResolvedValue([])
  mocked.fetchCardPurchases.mockResolvedValue([])
  mocked.fetchBudgets.mockResolvedValue([])
  mocked.fetchGoals.mockResolvedValue([])
  mocked.fetchPots.mockResolvedValue([])
  mocked.fetchReserveMovements.mockResolvedValue([])
  mocked.fetchWishlist.mockResolvedValue([])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  vi.mocked(itemsApi).fetchCompletions.mockResolvedValue([])
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
})
afterEach(() => vi.useRealTimers())

const section = () => screen.findByRole('region', { name: 'Wishlist' })

describe('Financeiro: wishlist', () => {
  it('vazia, explica e convida a adicionar', async () => {
    renderApp('/financeiro?ver=planos')
    const s = await section()
    expect(await within(s).findByText(/Anote o que quer comprar/)).toBeInTheDocument()
    expect(within(s).getByRole('button', { name: 'Adicionar item' })).toBeInTheDocument()
  })

  it('mostra preço, prioridade, quanto falta e o link da loja', async () => {
    mocked.fetchGoals.mockResolvedValue([goal()])
    mocked.fetchReserveMovements.mockResolvedValue([
      { goal_id: 'g1', pot_id: null, kind: 'saida', amount: 1000 },
    ])
    mocked.fetchWishlist.mockResolvedValue([
      wish({
        id: 'w2',
        name: 'Notebook',
        price: 4500,
        priority: 'media',
        goal_id: 'g1',
        url: null,
      }),
      wish(),
    ])
    renderApp('/financeiro?ver=planos')
    const s = await section()
    const tenis = await within(s).findByRole('listitem', { name: 'Tênis de corrida' })
    expect(tenis).toHaveTextContent('R$ 100,00 de R$ 400,00')
    expect(tenis).toHaveTextContent('Faltam R$ 300,00 · 25%')
    expect(within(tenis).getByText('Alta')).toBeInTheDocument()
    const link = within(tenis).getByRole('link', { name: /loja\.com\.br/ })
    expect(link).toHaveAttribute('href', 'https://www.loja.com.br/tenis')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')

    const notebook = within(s).getByRole('listitem', { name: 'Notebook' })
    expect(notebook).toHaveTextContent('R$ 3.000,00 de R$ 4.500,00')
    expect(notebook).toHaveTextContent('pela meta Notebook novo')
    expect(within(notebook).queryByRole('link')).not.toBeInTheDocument()
    // Alta antes de média.
    const rows = within(s).getAllByRole('listitem')
    expect(rows[0]).toBe(tenis)
  })

  it('cria um item, completando o link e validando', async () => {
    const user = userEvent.setup()
    mocked.fetchGoals.mockResolvedValue([goal()])
    mocked.createWishlistItem.mockResolvedValue(wish())
    renderApp('/financeiro?ver=planos')
    await user.click(await within(await section()).findByRole('button', { name: 'Adicionar item' }))
    const dialog = await screen.findByRole('dialog', { name: 'Novo item na wishlist' })

    await user.type(within(dialog).getByLabelText('Link da loja (opcional)'), 'não é link')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('O que você quer comprar?')).toBeInTheDocument()
    expect(within(dialog).getByText('Quanto custa?')).toBeInTheDocument()
    expect(within(dialog).getByText(/Cole o endereço da loja/)).toBeInTheDocument()
    expect(mocked.createWishlistItem).not.toHaveBeenCalled()

    await user.type(within(dialog).getByLabelText('O que é'), 'Fone')
    await user.type(within(dialog).getByLabelText('Preço (R$)'), '1.250,90')
    await user.clear(within(dialog).getByLabelText('Link da loja (opcional)'))
    await user.type(within(dialog).getByLabelText('Link da loja (opcional)'), 'loja.com/fone')
    await user.selectOptions(within(dialog).getByLabelText('Prioridade'), 'Baixa')
    await user.type(within(dialog).getByLabelText('Quanto já guardou (R$) (opcional)'), '50')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))

    await waitFor(() =>
      expect(mocked.createWishlistItem).toHaveBeenCalledWith({
        name: 'Fone',
        price: 1250.9,
        url: 'https://loja.com/fone',
        priority: 'baixa',
        goal_id: null,
        saved_amount: 50,
        position: 0,
      }),
    )
    expect(await screen.findByText('Na wishlist.')).toBeInTheDocument()
  })

  it('ligar a uma meta esconde o valor anotado e zera ele', async () => {
    const user = userEvent.setup()
    mocked.fetchGoals.mockResolvedValue([goal()])
    mocked.fetchWishlist.mockResolvedValue([wish()])
    renderApp('/financeiro?ver=planos')
    const s = await section()
    await user.click(await within(s).findByRole('button', { name: 'Editar Tênis de corrida' }))
    const dialog = await screen.findByRole('dialog', { name: 'Editar item' })
    expect(within(dialog).getByLabelText('Quanto já guardou (R$) (opcional)')).toHaveValue('100,00')
    await user.selectOptions(within(dialog).getByLabelText('Guardando numa meta'), 'Notebook novo')
    expect(within(dialog).queryByLabelText(/Quanto já guardou/)).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateWishlistItem).toHaveBeenCalledWith(
        'w1',
        expect.objectContaining({ goal_id: 'g1', saved_amount: 0 }),
      ),
    )
  })

  it('exclui com confirmação', async () => {
    const user = userEvent.setup()
    mocked.fetchWishlist.mockResolvedValue([wish()])
    renderApp('/financeiro?ver=planos')
    await user.click(
      await within(await section()).findByRole('button', { name: 'Editar Tênis de corrida' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Editar item' })
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    const confirm = within(dialog).getByRole('group', { name: 'Confirmar exclusão' })
    await user.click(within(confirm).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(mocked.deleteWishlistItem).toHaveBeenCalledWith('w1'))
  })

  it('comprei: lança a saída com valor e data', async () => {
    const user = userEvent.setup()
    mocked.fetchWishlist.mockResolvedValue([wish()])
    renderApp('/financeiro?ver=planos')
    await user.click(
      await within(await section()).findByRole('button', { name: 'Comprei Tênis de corrida' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Comprei: Tênis de corrida' })
    const amount = within(dialog).getByLabelText('Quanto pagou (R$)')
    expect(amount).toHaveValue('400,00')
    expect(within(dialog).getByLabelText('Data')).toHaveValue(TODAY)
    await user.clear(amount)
    await user.type(amount, '379,90')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar compra' }))
    await waitFor(() =>
      expect(mocked.purchaseWishlistItem).toHaveBeenCalledWith('w1', {
        amount: 379.9,
        on: TODAY,
      }),
    )
    expect(await screen.findByText('Compra registrada e lançada nas saídas.')).toBeInTheDocument()
  })

  it('comprei sem lançar a saída', async () => {
    const user = userEvent.setup()
    mocked.fetchWishlist.mockResolvedValue([wish()])
    renderApp('/financeiro?ver=planos')
    await user.click(
      await within(await section()).findByRole('button', { name: 'Comprei Tênis de corrida' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Comprei: Tênis de corrida' })
    await user.click(within(dialog).getByRole('checkbox', { name: /Lançar a saída/ }))
    expect(within(dialog).queryByLabelText('Quanto pagou (R$)')).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Registrar compra' }))
    await waitFor(() => expect(mocked.purchaseWishlistItem).toHaveBeenCalledWith('w1', null))
  })

  it('desfaz uma compra', async () => {
    const user = userEvent.setup()
    mocked.fetchWishlist.mockResolvedValue([
      wish({ purchased_at: '2026-12-20T10:00:00Z', transaction_id: 't1' }),
    ])
    renderApp('/financeiro?ver=planos')
    const s = await section()
    const bought = await within(s).findByRole('group', { name: 'Comprados' })
    await user.click(
      within(bought).getByRole('button', { name: 'Desfazer compra de Tênis de corrida' }),
    )
    await waitFor(() => expect(mocked.undoWishlistPurchase).toHaveBeenCalledWith('w1'))
    expect(
      await screen.findByText('Voltou para a wishlist e a saída foi apagada.'),
    ).toBeInTheDocument()
  })

  it('link que não é http(s) não vira link', async () => {
    mocked.fetchWishlist.mockResolvedValue([wish({ url: 'javascript:alert(1)' })])
    renderApp('/financeiro?ver=planos')
    const row = await within(await section()).findByRole('listitem', { name: 'Tênis de corrida' })
    expect(within(row).queryByRole('link')).not.toBeInTheDocument()
  })
})
