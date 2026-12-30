import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { SavingsPot, Transaction } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as api from './api'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
const mocked = vi.mocked(api)

const TODAY = '2026-12-23'

let seq = 0
const tx = (overrides: Partial<Transaction> = {}): Transaction => ({
  id: `t${++seq}`,
  user_id: 'u',
  kind: 'saida',
  amount: 10,
  description: 'Mercado',
  category: null,
  occurred_on: TODAY,
  notes: null,
  goal_id: null,
  account_id: null,
  is_reserve: false,
  pot_id: null,
  bill_id: null,
  bill_due_on: null,
  external_id: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  ...overrides,
})

const pot = (overrides: Partial<SavingsPot> = {}): SavingsPot => ({
  id: 'p1',
  user_id: 'u',
  name: 'Viagem',
  starting_amount: 100,
  position: 0,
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
  mocked.createTransaction.mockResolvedValue(tx())
  mocked.updateTransaction.mockResolvedValue()
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  vi.mocked(itemsApi).fetchCompletions.mockResolvedValue([])
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
})
afterEach(() => vi.useRealTimers())

const card = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement!
const pots = () => screen.findByRole('region', { name: 'Cofrinhos' })

describe('Financeiro: cofrinhos', () => {
  it('cria um cofrinho só com nome e recusa nome repetido', async () => {
    const user = userEvent.setup()
    mocked.fetchPots.mockResolvedValue([pot()])
    mocked.createPot.mockResolvedValue(pot())
    renderApp('/financeiro')
    await user.click(within(await pots()).getByRole('button', { name: 'Novo cofrinho' }))
    const dialog = screen.getByRole('dialog', { name: 'Novo cofrinho' })
    expect(within(dialog).queryByLabelText(/Até quando/)).not.toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Nome'), 'viagem')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Já existe um cofrinho com esse nome.')).toBeInTheDocument()
    await user.clear(within(dialog).getByLabelText('Nome'))
    await user.type(within(dialog).getByLabelText('Nome'), 'Presentes')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createPot).toHaveBeenCalledWith({
        name: 'Presentes',
        starting_amount: 0,
        position: 1,
      }),
    )
  })

  it('guarda dinheiro como reserva, fora das saídas', async () => {
    const user = userEvent.setup()
    mocked.fetchPots.mockResolvedValue([pot()])
    mocked.fetchReserveMovements.mockResolvedValue([
      { goal_id: null, pot_id: 'p1', kind: 'saida', amount: 50 },
    ])
    mocked.fetchTransactions.mockResolvedValue([
      tx({ kind: 'entrada', amount: 1000, description: 'Salário' }),
      tx({ amount: 200 }),
      tx({ amount: 50, is_reserve: true, pot_id: 'p1', description: 'Guardado: Viagem' }),
    ])
    renderApp('/financeiro')
    const row = within(await pots()).getByRole('listitem', { name: 'Viagem' })
    expect(row).toHaveTextContent('R$ 150,00')
    expect(card('Saídas')).toHaveTextContent('R$ 200,00')
    expect(card('Reservas')).toHaveTextContent('R$ 50,00')
    expect(card('Saldo do mês')).toHaveTextContent('R$ 750,00')

    await user.click(within(row).getByRole('button', { name: 'Movimentar Viagem' }))
    const dialog = screen.getByRole('dialog', { name: 'Movimentar Viagem' })
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '30')
    await user.click(within(dialog).getByRole('button', { name: 'Guardar dinheiro' }))
    await waitFor(() =>
      expect(mocked.createTransaction).toHaveBeenCalledWith({
        kind: 'saida',
        amount: 30,
        description: 'Guardado: Viagem',
        category: 'Reservas',
        occurred_on: TODAY,
        is_reserve: true,
        goal_id: null,
        pot_id: 'p1',
      }),
    )
  })

  it('transforma uma saída já registrada em reserva, e de volta', async () => {
    const user = userEvent.setup()
    mocked.fetchPots.mockResolvedValue([pot()])
    mocked.fetchTransactions.mockResolvedValue([
      tx({ id: 'a', description: 'Caixinha', category: 'Lazer' }),
      tx({
        id: 'b',
        description: 'Era gasto',
        is_reserve: true,
        pot_id: 'p1',
        category: 'Reservas',
      }),
    ])
    renderApp('/financeiro/lancamentos')
    await user.click(await screen.findByRole('button', { name: /^Caixinha.*saída/ }))
    let dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: 'Reserva' }))
    await user.selectOptions(within(dialog).getByLabelText('Onde'), 'Viagem')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateTransaction).toHaveBeenCalledWith(
        'a',
        expect.objectContaining({ is_reserve: true, pot_id: 'p1', category: 'Reservas' }),
      ),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: /^Era gasto.*reserva guardada/ }))
    dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('radio', { name: 'Guardar' })).toBeChecked()
    await user.click(within(dialog).getByRole('radio', { name: 'Saída' }))
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateTransaction).toHaveBeenCalledWith(
        'b',
        expect.objectContaining({ kind: 'saida', is_reserve: false, pot_id: null, category: null }),
      ),
    )
  })
})

describe('Entradas e saídas', () => {
  beforeEach(() => {
    mocked.fetchTransactions.mockResolvedValue([
      tx({ id: 'sal', kind: 'entrada', amount: 1000, description: 'Pix recebido' }),
      tx({ kind: 'entrada', amount: 300, description: 'Bolsa de dezembro', category: 'Bolsa' }),
      tx({ amount: 80, description: 'Cinema', category: 'Lazer' }),
      tx({ amount: 50, is_reserve: true, description: 'Guardado' }),
    ])
  })
  const list = () => screen.getByRole('region', { name: 'Lançamentos' })

  it('abre a partir do Financeiro no mesmo mês', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/financeiro?mes=2026-11')
    await user.click(await screen.findByRole('link', { name: 'Ver entradas e saídas' }))
    expect(await screen.findByRole('heading', { name: 'Entradas e saídas' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?mes=2026-11')
    expect(screen.getByText('novembro de 2026')).toBeInTheDocument()
  })

  it('filtra por tipo e categoria', async () => {
    const user = userEvent.setup()
    renderApp('/financeiro/lancamentos')
    const income = await screen.findByRole('region', { name: 'Entradas por categoria' })
    expect(within(list()).getAllByRole('listitem')).toHaveLength(4)
    await user.click(within(income).getByRole('button', { name: /Bolsa/ }))
    expect(within(list()).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.queryByRole('region', { name: 'Saídas por categoria' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reservas' }))
    expect(within(list()).getByRole('button', { name: /reserva guardada/ })).toBeInTheDocument()
    expect(within(list()).getAllByRole('listitem')).toHaveLength(1)
  })

  it('edita e categoriza uma receita, com sugestões de receita', async () => {
    const user = userEvent.setup()
    renderApp('/financeiro/lancamentos')
    await user.click(await screen.findByRole('button', { name: /^Pix recebido.*Sem categoria/ }))
    const dialog = screen.getByRole('dialog', { name: 'Editar lançamento' })
    const options = [...dialog.querySelectorAll('datalist option')].map((o) =>
      o.getAttribute('value'),
    )
    expect(options).toEqual(expect.arrayContaining(['Bolsa', 'Salário']))
    expect(options).not.toContain('Lazer')
    await user.type(within(dialog).getByLabelText(/Categoria/), 'Salário')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateTransaction).toHaveBeenCalledWith(
        'sal',
        expect.objectContaining({ kind: 'entrada', category: 'Salário', is_reserve: false }),
      ),
    )
  })
})
