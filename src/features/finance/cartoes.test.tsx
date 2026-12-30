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
  external_id: null,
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
  installments: null,
  last_installment: null,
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
  credit_limit: null,
  cashback_balance: 0,
  created_at: '',
  updated_at: '',
}
const fatura = bill({ id: 'f1', name: 'Fatura Roxo', amount: 0, due_day: 28, card_id: 'k1' })
const fone: CardPurchase = {
  id: 'c1',
  user_id: 'u',
  card_id: 'k1',
  kind: 'compra',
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
    await user.type(within(dialog).getByLabelText(/^Limite/), '2.500')
    await user.type(within(dialog).getByLabelText(/^Cashback acumulado/), '35,90')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createCard).toHaveBeenCalledWith({
        name: 'Roxo',
        closingDay: 3,
        dueDay: 10,
        nextDue: '2027-01-10',
        limit: 2500,
        cashback: 35.9,
      }),
    )
  })

  it('mostra a fatura e paga o valor das compras', async () => {
    const user = userEvent.setup()
    withCard()
    renderApp('/financeiro/cartoes?mes=2026-12')
    const box = await region('Roxo')
    expect(box).toHaveTextContent('R$ 100,00 nesta fatura')
    expect(box).toHaveTextContent('Fechou em 03/12 · vence 28/12')
    expect(await region('Compras')).toHaveTextContent('parcela 1 de 3')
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
        kind: 'compra',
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
    renderApp('/financeiro/cartoes?mes=2026-12')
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

  it('no Financeiro, tocar numa categoria ou num mês filtra a tela', async () => {
    const user = userEvent.setup()
    withCard()
    mocked.fetchCardPurchases.mockResolvedValue([
      {
        ...fone,
        id: 'm1',
        description: 'Mercado',
        category: 'Alimentação',
        amount: 80,
        installments: 1,
        purchased_on: '2026-12-12',
        first_invoice: '2027-01-01',
      },
      {
        ...fone,
        id: 'm2',
        description: 'Padaria',
        category: 'Alimentação',
        amount: 25,
        installments: 1,
        purchased_on: '2026-11-12',
        first_invoice: '2026-12-01',
      },
    ])
    mocked.fetchTransactions.mockResolvedValue([
      tx({ description: 'Uber', category: 'Transporte', amount: 20 }),
      tx({ description: 'Fatura Roxo', amount: 300, bill_id: 'f1', bill_due_on: '2026-12-28' }),
    ])
    const { router } = renderApp('/financeiro')
    const list = within(await region('Últimos gastos'))
    expect(await region('Gastos de dezembro')).toHaveTextContent(
      'R$ 100,00 R$ 80,00 no cartão e R$ 20,00 na conta',
    )
    expect(list.queryByText('Fatura Roxo')).not.toBeInTheDocument()

    await user.click(
      within(await region('Por categoria')).getByRole('button', { name: /^Alimentação/ }),
    )
    expect(list.getAllByRole('listitem')).toHaveLength(1)
    expect(await region('Orçamento do mês')).toHaveTextContent('Sem orçamento para Alimentação.')
    expect(await region('Contas do mês')).toHaveTextContent(
      'Nenhuma conta de Alimentação vence neste mês.',
    )

    const history = within(await region('Mês a mês: Alimentação'))
    await user.click(history.getByRole('button', { name: 'novembro de 2026: R$ 25,00' }))
    expect(router.state.location.search).toBe('?mes=2026-11')
    expect(await region('Gastos de novembro: Alimentação')).toHaveTextContent('Tudo no cartão')

    await user.click(
      within(await region('Últimos gastos')).getByRole('button', { name: /Padaria/ }),
    )
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('Descrição')).toHaveValue('Padaria')
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await user.click(screen.getByRole('button', { name: 'Tirar o filtro Alimentação' }))
    expect(await region('Mês a mês')).toBeInTheDocument()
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
    const fixed = within(await region('Contas fixas'))
    expect(fixed.queryByRole('listitem', { name: 'Fatura Roxo' })).not.toBeInTheDocument()
    expect(stat('Falta pagar')).toHaveTextContent('R$ 100,00')
  })

  it('registra um cashback, que abate a fatura', async () => {
    const user = userEvent.setup()
    withCard()
    mocked.createCardPurchase.mockResolvedValue()
    renderApp('/financeiro/cartoes')
    await user.click(await screen.findByRole('button', { name: 'Compra' }))
    const dialog = screen.getByRole('dialog', { name: 'Nova compra no cartão' })
    await user.selectOptions(within(dialog).getByLabelText('Tipo'), 'Cashback resgatado')
    expect(within(dialog).queryByLabelText('Parcelas')).not.toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Descrição'), 'Cashback do mês')
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '12,30')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createCardPurchase).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'cashback', amount: -12.3, installments: 1 }),
      ),
    )
  })

  describe('painel', () => {
    const azul: CreditCard = {
      ...cartao,
      id: 'k2',
      name: 'Azul',
      credit_limit: 1000,
      cashback_balance: 35.9,
    }
    const buy = (o: Partial<CardPurchase>): CardPurchase => ({
      ...fone,
      id: `p${++seq}`,
      installments: 1,
      purchased_on: '2026-12-10',
      first_invoice: '2027-01-01',
      last_invoice: '2027-01-01',
      ...o,
    })
    const openPanel = (path = '/financeiro/cartoes') => {
      mocked.fetchCards.mockResolvedValue([azul, cartao])
      mocked.fetchBills.mockResolvedValue([
        fatura,
        bill({ id: 'f2', name: 'Fatura Azul', amount: 0, due_day: 28, card_id: 'k2' }),
      ])
      mocked.fetchCardPurchases.mockResolvedValue([
        fone,
        buy({ description: 'Uber', category: 'Transporte', amount: 20 }),
        buy({ description: 'UBER', category: 'Transporte', amount: 15.5, card_id: 'k2' }),
        buy({ description: 'Padaria', category: 'Alimentação', amount: 30, card_id: 'k2' }),
        buy({ kind: 'cashback', description: 'Cashback', category: null, amount: -5 }),
      ])
      renderApp(path)
      return userEvent.setup()
    }

    it('abre na fatura em aberto, compara com a anterior e mostra o que vem', async () => {
      openPanel()
      await region('Roxo')
      expect(stat('Faturas de janeiro')).toHaveTextContent(
        'R$ 160,50R$ 60,50 a mais que a de dezembro',
      )
      expect(stat('Já assumido nas próximas')).toHaveTextContent(
        'R$ 100,00Parcelas até fevereiro de 2027',
      )
      expect(stat('Cashback acumulado')).toHaveTextContent('R$ 35,90R$ 5,00 já abatidos em faturas')
      expect(await region('Azul')).toHaveTextContent(
        'R$ 45,50 do limite de R$ 1.000,00 · R$ 954,50 livres',
      )
      expect(screen.getByRole('meter', { name: 'Limite usado de Azul' })).toHaveAttribute(
        'aria-valuenow',
        '5',
      )
    })

    it('tocar numa categoria filtra as compras e a evolução', async () => {
      const user = openPanel()
      const bars = await region('Por categoria')
      await user.click(within(bars).getByRole('button', { name: /^Transporte · 2 compras/ }))
      const list = await region('Compras')
      expect(within(list).getAllByRole('listitem')).toHaveLength(2)
      expect(list).toHaveTextContent('2 itens · R$ 35,50')
      const history = await region('Evolução das faturas: Transporte')
      expect(
        within(history).getByRole('button', { name: 'janeiro de 2027: R$ 35,50' }),
      ).toHaveAttribute('aria-current', 'true')

      // Outro mês mantém o filtro.
      await user.click(within(history).getByRole('button', { name: /^dezembro de 2026/ }))
      expect(list).toHaveTextContent('Nada de Transporte na fatura de dezembro de 2026.')
      await user.click(within(list).getByRole('button', { name: 'Tirar o filtro Transporte' }))
      expect(list).toHaveTextContent('1 item · R$ 100,00')
    })

    it('junta o mesmo lugar escrito de jeitos diferentes', async () => {
      openPanel()
      const bars = await region('Por lugar')
      expect(within(bars).getByRole('button', { name: /^Uber · 2 compras/i })).toHaveTextContent(
        'R$ 35,50',
      )
    })

    it('mostra só o cartão escolhido', async () => {
      const user = openPanel()
      await user.click(
        within(await screen.findByRole('group', { name: 'Cartão' })).getByRole('button', {
          name: 'Azul',
        }),
      )
      expect(screen.queryByRole('region', { name: 'Roxo' })).not.toBeInTheDocument()
      expect(stat('Fatura de janeiro')).toHaveTextContent('R$ 45,50')
    })
  })

  describe('importar fatura', () => {
    const csv = (text: string) => new File([text], 'fatura.csv', { type: 'text/csv' })
    // O cartão fecha no dia 3 e vence no 28: a fatura de dezembro.
    const FILE = `date,title,amount
2026-12-01,Uber - NuPay,"20,00"
2026-11-28,Uber,"15,00"
2026-11-20,Loja do fone - Parcela 1/3,"100,00"
2026-11-19,Pagamento recebido,"-80,00"`

    async function openImport(text = FILE) {
      const user = userEvent.setup()
      renderApp('/financeiro/cartoes')
      await user.click(await screen.findByRole('button', { name: 'Importar fatura de Roxo' }))
      const dialog = screen.getByRole('dialog', { name: 'Importar fatura: Roxo' })
      await user.upload(within(dialog).getByLabelText('Escolher arquivo CSV'), csv(text))
      return { user, dialog }
    }

    it('mostra a prévia, ignora o que já existe e salva tudo de uma vez', async () => {
      withCard()
      mocked.importCardPurchases.mockResolvedValue(2)
      const { user, dialog } = await openImport()
      expect(await within(dialog).findByText('Os dois batem.')).toBeInTheDocument()
      expect(within(dialog).getByLabelText('Fatura que vence em')).toHaveValue('2026-12')
      expect(dialog).toHaveTextContent('Você registrou como “Fone”.')
      expect(within(dialog).getByRole('checkbox', { name: /Loja do fone/ })).not.toBeChecked()
      expect(within(dialog).getByRole('checkbox', { name: /Pagamento/ })).not.toBeChecked()

      // Uma categoria vale para o lugar todo.
      const [first, second] = within(dialog).getAllByLabelText(/^Categoria de Uber/)
      await user.clear(first)
      await user.type(first, 'Trabalho')
      expect(second).toHaveValue('Trabalho')
      await user.click(within(dialog).getByRole('button', { name: 'Importar 2 itens' }))

      const uber = {
        kind: 'compra',
        description: 'Uber',
        category: 'Trabalho',
        installments: 1,
        first_invoice: '2026-12-01',
      }
      await waitFor(() =>
        expect(mocked.importCardPurchases).toHaveBeenCalledWith(
          'k1',
          [
            { ...uber, amount: 20, purchased_on: '2026-12-01' },
            { ...uber, amount: 15, purchased_on: '2026-11-28' },
          ],
          [],
        ),
      )
      expect(
        await screen.findByText('2 itens importados na fatura de dezembro de 2026.'),
      ).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('troca a parcela avulsa pela compra parcelada', async () => {
      withCard()
      const avulsa = {
        ...fone,
        id: 'c2',
        description: 'Tênis 2/2',
        amount: 50,
        installments: 1,
        first_invoice: '2027-01-01',
        last_invoice: '2027-01-01',
      }
      mocked.fetchCardPurchases.mockResolvedValue([avulsa])
      mocked.importCardPurchases.mockResolvedValue(1)
      const { user, dialog } = await openImport(
        'date,title,amount\n2026-11-25,Loja Verde - Parcela 1/2,"50,00"',
      )
      await user.selectOptions(
        await within(dialog).findByLabelText('Fatura que vence em'),
        'dezembro de 2026',
      )
      expect(await within(dialog).findByText(/Entra no lugar de “Tênis 2\/2”/)).toBeInTheDocument()
      await user.click(within(dialog).getByRole('button', { name: 'Importar 1 item' }))
      await waitFor(() =>
        expect(mocked.importCardPurchases).toHaveBeenCalledWith(
          'k1',
          [expect.objectContaining({ description: 'Tênis', amount: 100, installments: 2 })],
          ['c2'],
        ),
      )
    })

    it('se falhar, avisa e mantém a prévia', async () => {
      withCard()
      mocked.importCardPurchases.mockRejectedValue(new Error('rede'))
      const { user, dialog } = await openImport()
      await user.click(await within(dialog).findByRole('button', { name: 'Importar 2 itens' }))
      expect(await within(dialog).findByRole('alert')).toHaveTextContent('Nada foi salvo')
      expect(within(dialog).getByText('Os dois batem.')).toBeInTheDocument()
    })
  })
})
