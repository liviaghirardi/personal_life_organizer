import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { CardPurchase, CreditCard, RecurringBillWithItem, Transaction } from '../../lib/db'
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
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  ...overrides,
})

const bill = (overrides: Partial<RecurringBillWithItem> = {}): RecurringBillWithItem => ({
  id: 'b1',
  user_id: 'u',
  name: 'Celular',
  amount: 49.9,
  category: 'Contas',
  due_day: 28,
  card_id: null,
  item_id: 'i1',
  created_at: '',
  updated_at: '',
  item: { id: 'i1', date: '2026-12-28', rrule: 'FREQ=MONTHLY;BYMONTHDAY=28', archived_at: null },
  ...overrides,
})
const cartao: CreditCard = {
  id: 'k1',
  user_id: 'u',
  name: 'Roxo',
  closing_day: 3,
  created_at: '',
  updated_at: '',
}
const fatura = bill({ id: 'f1', name: 'Fatura Roxo', amount: 0, due_day: 28, card_id: 'k1' })
const fone: CardPurchase = {
  id: 'c1',
  user_id: 'u',
  card_id: 'k1',
  description: 'Fone',
  category: 'Compras',
  amount: 300,
  installments: 3,
  purchased_on: '2026-11-20',
  first_invoice: '2026-12-01',
  last_invoice: '2027-02-01',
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

const region = (name: string) => screen.findByRole('region', { name })
const stat = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement!

const withCard = () => {
  mocked.fetchCards.mockResolvedValue([cartao])
  mocked.fetchBills.mockResolvedValue([fatura])
  mocked.fetchCardPurchases.mockResolvedValue([fone])
}

describe('Cartões de crédito', () => {
  it('cadastra um cartão', async () => {
    const user = userEvent.setup()
    mocked.createCard.mockResolvedValue(cartao)
    renderApp('/financeiro/cartoes')
    await user.click(await screen.findByRole('button', { name: 'Cartão' }))
    const dialog = screen.getByRole('dialog', { name: 'Novo cartão' })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getAllByText('Um dia de 1 a 31.')).toHaveLength(2)
    await user.type(within(dialog).getByLabelText('Nome'), 'Roxo')
    await user.type(within(dialog).getByLabelText('Fatura fecha no dia'), '3')
    await user.type(within(dialog).getByLabelText('Fatura vence no dia'), '10')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createCard).toHaveBeenCalledWith({
        name: 'Roxo',
        closingDay: 3,
        dueDay: 10,
        nextDue: '2027-01-10',
      }),
    )
  })

  it('mostra a fatura e paga o valor das compras', async () => {
    const user = userEvent.setup()
    withCard()
    renderApp('/financeiro/cartoes')
    const box = await region('Roxo')
    expect(box).toHaveTextContent('R$ 100,00 em compras nesta fatura')
    expect(box).toHaveTextContent('parcela 1 de 3')
    await user.click(within(box).getByRole('button', { name: 'Pagar Fatura Roxo' }))
    const dialog = screen.getByRole('dialog', { name: 'Pagar Fatura Roxo' })
    expect(within(dialog).getByLabelText('Valor pago (R$)')).toHaveValue('100,00')
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como paga' }))
    await waitFor(() =>
      expect(mocked.createTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 100, bill_id: 'f1', bill_due_on: '2026-12-28' }),
      ),
    )
  })

  it('registra uma compra parcelada na fatura certa, que pode ser trocada', async () => {
    const user = userEvent.setup()
    withCard()
    mocked.createCardPurchase.mockResolvedValue()
    renderApp('/financeiro/cartoes')
    await user.click(await screen.findByRole('button', { name: 'Compra' }))
    const dialog = screen.getByRole('dialog', { name: 'Nova compra no cartão' })
    await user.type(within(dialog).getByLabelText('Descrição'), 'Tênis')
    await user.type(within(dialog).getByLabelText('Valor total (R$)'), '250')
    await user.clear(within(dialog).getByLabelText('Parcelas'))
    await user.type(within(dialog).getByLabelText('Parcelas'), '5')
    expect(dialog).toHaveTextContent('5x de R$ 50,00')
    const invoice = within(dialog).getByLabelText('Primeira fatura')
    // Hoje é 23/12 e a fatura de dezembro fechou no dia 3.
    expect(invoice).toHaveValue('2027-01')
    await user.selectOptions(invoice, '2027-02')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createCardPurchase).toHaveBeenCalledWith({
        card_id: 'k1',
        amount: 250,
        installments: 5,
        purchased_on: TODAY,
        description: 'Tênis',
        category: null,
        first_invoice: '2027-02-01',
      }),
    )
    expect(await screen.findByText(/na fatura de fevereiro de 2027/)).toBeInTheDocument()
  })

  it('edita uma compra sem trocar a fatura', async () => {
    const user = userEvent.setup()
    withCard()
    mocked.updateCardPurchase.mockResolvedValue()
    renderApp('/financeiro/cartoes')
    await user.click(await screen.findByRole('button', { name: /^Editar compra ?Fone/ }))
    const dialog = screen.getByRole('dialog', { name: 'Editar compra' })
    await user.type(within(dialog).getByLabelText('Descrição'), ' novo')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateCardPurchase).toHaveBeenCalledWith(
        'c1',
        expect.objectContaining({ description: 'Fone novo', first_invoice: '2026-12-01' }),
      ),
    )
  })

  it('no Financeiro, a compra não entra nas saídas e a fatura está nas contas', async () => {
    withCard()
    renderApp('/financeiro')
    const month = await region('Contas do mês')
    expect(within(month).getByRole('listitem', { name: 'Fatura Roxo' })).toHaveTextContent(
      'R$ 100,00',
    )
    expect(within(month).getByRole('link', { name: 'Ver compras: Fatura Roxo' })).toHaveAttribute(
      'href',
      '/financeiro/cartoes?mes=2026-12',
    )
    expect(stat('Saídas')).toHaveTextContent('R$ 0,00')
  })

  it('a fatura não aparece no cadastro de contas fixas', async () => {
    withCard()
    renderApp('/financeiro/contas')
    expect(await region('Contas fixas')).not.toHaveTextContent('Fatura Roxo')
    expect(stat('Falta pagar')).toHaveTextContent('R$ 100,00')
  })
})
