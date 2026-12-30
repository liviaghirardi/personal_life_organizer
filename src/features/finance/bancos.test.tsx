import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AccountTransfer, BankAccount, SavingsPot, Transaction } from '../../lib/db'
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

const banco: BankAccount = {
  id: 'a1',
  user_id: 'u',
  name: 'Banco',
  starting_amount: 1000,
  starting_on: '2026-12-01',
  is_default: true,
  created_at: '',
  updated_at: '',
}
const carteira: BankAccount = { ...banco, id: 'a2', name: 'Carteira', is_default: false }
const transfer: AccountTransfer = {
  id: 'x1',
  user_id: 'u',
  from_account_id: 'a1',
  to_account_id: null,
  from_external_id: null,
  to_external_id: null,
  amount: 40,
  occurred_on: '2026-12-10',
  notes: null,
  created_at: '',
  updated_at: '',
}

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

const withAccounts = () => {
  mocked.fetchAccounts.mockResolvedValue([banco, carteira])
  mocked.fetchAccountBalances.mockResolvedValue([
    { account_id: 'a1', balance: 850.1 },
    { account_id: 'a2', balance: -20.05 },
  ])
}

describe('Contas bancárias', () => {
  it('cria uma conta com o saldo de hoje', async () => {
    const user = userEvent.setup()
    mocked.createAccount.mockResolvedValue()
    renderApp('/financeiro/bancos')
    await user.click(await screen.findByRole('button', { name: 'Conta' }))
    const dialog = screen.getByRole('dialog', { name: 'Nova conta bancária' })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Quanto há nela hoje?')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Nome'), 'Banco')
    await user.type(within(dialog).getByLabelText('Saldo hoje (R$)'), '-80,50')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createAccount).toHaveBeenCalledWith({
        name: 'Banco',
        starting_amount: -80.5,
        starting_on: TODAY,
        is_default: false,
      }),
    )
  })

  it('mostra os saldos e corrige só a diferença', async () => {
    const user = userEvent.setup()
    withAccounts()
    mocked.updateAccount.mockResolvedValue()
    renderApp('/financeiro/bancos')
    const box = await screen.findByRole('region', { name: 'Saldo hoje' })
    expect(box).toHaveTextContent('R$ 830,05')
    expect(within(box).getByRole('listitem', { name: 'Carteira' })).toHaveTextContent('-R$ 20,05')
    await user.click(within(box).getByRole('button', { name: 'Editar conta Banco' }))
    const dialog = screen.getByRole('dialog')
    const balance = within(dialog).getByLabelText('Saldo hoje (R$)')
    expect(balance).toHaveValue('850,10')
    await user.clear(balance)
    await user.type(balance, '900')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateAccount).toHaveBeenCalledWith('a1', {
        name: 'Banco',
        starting_amount: 1049.9,
      }),
    )
  })

  it('transfere entre contas e recusa a mesma conta', async () => {
    const user = userEvent.setup()
    withAccounts()
    mocked.createTransfer.mockResolvedValue()
    renderApp('/financeiro/bancos')
    await user.click(await screen.findByRole('button', { name: 'Transferir' }))
    const dialog = screen.getByRole('dialog', { name: 'Nova transferência' })
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '200')
    await user.selectOptions(within(dialog).getByLabelText('Entra em'), 'Banco')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Escolha outra conta.')).toBeInTheDocument()
    await user.selectOptions(within(dialog).getByLabelText('Entra em'), 'Carteira')
    fireEvent.change(within(dialog).getByLabelText('Dia'), { target: { value: '2026-11-30' } })
    expect(dialog).toHaveTextContent('O saldo de Carteira começa em 01/12 e não muda')
    fireEvent.change(within(dialog).getByLabelText('Dia'), { target: { value: TODAY } })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createTransfer).toHaveBeenCalledWith({
        from_account_id: 'a1',
        to_account_id: 'a2',
        amount: 200,
        occurred_on: TODAY,
        notes: null,
      }),
    )
  })

  it('edita e exclui transferência com conta que já foi excluída', async () => {
    const user = userEvent.setup()
    withAccounts()
    mocked.fetchTransfers.mockResolvedValue([transfer])
    mocked.deleteTransfer.mockResolvedValue()
    renderApp('/financeiro/bancos')
    await user.click(
      await screen.findByRole('button', { name: /De Banco para Conta fora do LUNÉ, R\$ 40,00/ }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Editar transferência' })
    expect(within(dialog).getByLabelText('Entra em')).toHaveDisplayValue('Conta fora do LUNÉ')
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(mocked.deleteTransfer).toHaveBeenCalledWith('x1'))
  })
})

describe('Conta nos lançamentos', () => {
  it('novo lançamento já vem com a principal e pode trocar', async () => {
    const user = userEvent.setup()
    withAccounts()
    renderApp('/financeiro')
    await user.click(await screen.findByRole('button', { name: 'Lançamento' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('Conta')).toHaveDisplayValue('Banco')
    await user.selectOptions(within(dialog).getByLabelText('Conta'), 'Carteira')
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '10')
    await user.type(within(dialog).getByLabelText('Descrição'), 'Pão')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ description: 'Pão', account_id: 'a2' }),
      ),
    )
  })

  it('lançamento antigo continua sem conta ao editar, e avisa se for anterior ao saldo', async () => {
    const user = userEvent.setup()
    withAccounts()
    mocked.fetchTransactions.mockResolvedValue([
      tx({ id: 'v', description: 'Velho', occurred_on: '2026-11-20' }),
    ])
    renderApp('/financeiro/lancamentos?mes=2026-11')
    await user.click(await screen.findByRole('button', { name: /^Velho/ }))
    const dialog = screen.getByRole('dialog')
    const choice = within(dialog).getByLabelText('Conta')
    expect(choice).toHaveDisplayValue('Sem conta')
    await user.selectOptions(choice, 'Banco')
    expect(dialog).toHaveTextContent('Um lançamento anterior não muda o saldo.')
    await user.selectOptions(choice, 'Sem conta')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateTransaction).toHaveBeenCalledWith(
        'v',
        expect.objectContaining({ account_id: null }),
      ),
    )
  })

  it('guardar no cofrinho sai da conta escolhida', async () => {
    const user = userEvent.setup()
    withAccounts()
    mocked.fetchPots.mockResolvedValue([pot()])
    renderApp('/financeiro')
    await user.click(await screen.findByRole('button', { name: 'Movimentar Viagem' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('Sai da conta')).toHaveDisplayValue('Banco')
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '30')
    await user.click(within(dialog).getByRole('button', { name: 'Guardar dinheiro' }))
    await waitFor(() =>
      expect(mocked.createTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'saida', is_reserve: true, account_id: 'a1' }),
      ),
    )
  })

  it('filtra os lançamentos de uma conta pelo link do saldo', async () => {
    const user = userEvent.setup()
    withAccounts()
    mocked.fetchTransactions.mockResolvedValue([
      tx({ description: 'Do banco', account_id: 'a1' }),
      tx({ description: 'Da carteira', account_id: 'a2' }),
      tx({ description: 'Solto' }),
    ])
    renderApp('/financeiro/bancos')
    await user.click(await screen.findByRole('link', { name: 'Ver lançamentos de Carteira' }))
    expect(await screen.findByText('Da carteira')).toBeInTheDocument()
    expect(screen.queryByText('Do banco')).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Conta'), 'Sem conta')
    expect(screen.getByText('Solto')).toBeInTheDocument()
    expect(screen.queryByText('Da carteira')).not.toBeInTheDocument()
  })
})
