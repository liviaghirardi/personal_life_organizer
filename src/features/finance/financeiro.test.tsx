import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Budget, FinancialGoal, RecurringBillWithItem, Transaction } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as api from './api'
import { readStatementPdf } from './statementPdf'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('./statementPdf', async (original) => ({
  ...(await original<typeof import('./statementPdf')>()),
  readStatementPdf: vi.fn(),
}))
vi.mock('../inbox/api')
const mocked = vi.mocked(api)

// Quarta-feira, 23/12/2026.
const TODAY = '2026-12-23'

let seq = 0
function tx(overrides: Partial<Transaction> = {}): Transaction {
  seq++
  return {
    id: `t${seq}`,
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
  }
}

function bill(overrides: Partial<RecurringBillWithItem> = {}): RecurringBillWithItem {
  return {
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
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    item: { id: 'i1', date: '2026-12-28', rrule: 'FREQ=MONTHLY;BYMONTHDAY=28', archived_at: null },
    ...overrides,
  }
}

function budget(overrides: Partial<Budget> = {}): Budget {
  return {
    id: 'o1',
    user_id: 'u',
    category: 'Alimentação',
    monthly_limit: 300,
    position: 0,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

function goal(overrides: Partial<FinancialGoal> = {}): FinancialGoal {
  return {
    id: 'g1',
    user_id: 'u',
    name: 'Reserva de emergência',
    target_amount: 6000,
    target_date: '2027-05-31',
    starting_amount: 1000,
    color: '#F0E4BD',
    position: 0,
    achieved_at: null,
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

const card = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement!

describe('Financeiro', () => {
  it('mostra o resumo do mês: entradas, saídas e saldo', async () => {
    mocked.fetchTransactions.mockResolvedValue([
      tx({
        kind: 'entrada',
        amount: 1680,
        description: 'Salário',
        category: 'Salário',
        occurred_on: '2026-12-05',
      }),
      tx({ amount: 1067.6, description: 'Mensalidade', occurred_on: '2026-12-10' }),
      // Pagamento antecipado de conta de dezembro: fica fora do resumo de dezembro.
      tx({ amount: 99, description: 'Antecipado', occurred_on: '2026-11-30' }),
    ])
    renderApp('/financeiro')

    expect(
      await screen.findByRole('heading', { name: 'Seu dinheiro, sem sustos' }),
    ).toBeInTheDocument()
    expect(mocked.fetchTransactions).toHaveBeenCalledWith('2026-07-01', '2026-12-31')
    await waitFor(() => expect(card('Entradas')).toHaveTextContent('R$ 1.680,00'))
    expect(card('Saídas')).toHaveTextContent('R$ 1.067,60')
    expect(card('Saldo do mês')).toHaveTextContent('R$ 612,40')

    const list = screen.getByRole('region', { name: 'Últimos gastos' })
    expect(
      within(list).getByRole('button', { name: /Mensalidade.*10\/12.*saída de\s*R\$ 1\.067,60/ }),
    ).toBeInTheDocument()
    expect(within(list).queryByText('Antecipado')).not.toBeInTheDocument()
  })

  it('registra um lançamento, com validação', async () => {
    const user = userEvent.setup()
    mocked.createTransaction.mockResolvedValue(tx())
    renderApp('/financeiro')

    await user.click(await screen.findByRole('button', { name: 'Lançamento' }))
    const dialog = screen.getByRole('dialog', { name: 'Novo lançamento' })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByLabelText('Valor (R$)')).toHaveFocus()
    expect(within(dialog).getByText('Quanto foi?')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Valor (R$)'), '12,345')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Use um valor como 49,90.')).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText('Valor (R$)'))
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '1.234,56')
    await user.click(within(dialog).getByRole('radio', { name: 'Entrada' }))
    await user.type(within(dialog).getByLabelText('Descrição'), ' Bolsa ')
    await user.type(within(dialog).getByLabelText(/Categoria/), 'Salário')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))

    await waitFor(() =>
      expect(mocked.createTransaction).toHaveBeenCalledWith({
        kind: 'entrada',
        amount: 1234.56,
        description: 'Bolsa',
        category: 'Salário',
        occurred_on: TODAY,
        notes: null,
        is_reserve: false,
        goal_id: null,
        pot_id: null,
      }),
    )
    expect(await screen.findByText('Entrada registrada.')).toBeInTheDocument()
  })

  it('edita e exclui um lançamento', async () => {
    const user = userEvent.setup()
    mocked.fetchTransactions.mockResolvedValue([
      tx({ id: 't-x', amount: 49.9, description: 'Mercado' }),
    ])
    renderApp('/financeiro')

    await user.click(await screen.findByRole('button', { name: /Mercado.*saída de\s*R\$ 49,90/ }))
    const dialog = screen.getByRole('dialog', { name: 'Editar lançamento' })
    expect(within(dialog).getByLabelText('Valor (R$)')).toHaveValue('49,90')
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    await user.click(
      within(within(dialog).getByRole('group', { name: 'Confirmar exclusão' })).getByRole(
        'button',
        {
          name: 'Excluir',
        },
      ),
    )
    await waitFor(() => expect(mocked.deleteTransaction).toHaveBeenCalledWith('t-x'))
  })

  it('mostra as contas do mês e marca como paga', async () => {
    const user = userEvent.setup()
    mocked.fetchBills.mockResolvedValue([
      bill(),
      bill({
        id: 'b2',
        name: 'Aluguel',
        amount: 800,
        item: {
          id: 'i2',
          date: '2026-12-05',
          rrule: 'FREQ=MONTHLY;BYMONTHDAY=5',
          archived_at: null,
        },
      }),
    ])
    mocked.fetchBillPayments.mockResolvedValue([
      tx({
        id: 'pay',
        amount: 800,
        description: 'Aluguel',
        bill_id: 'b2',
        bill_due_on: '2026-12-05',
        occurred_on: '2026-12-04',
      }),
    ])
    mocked.createTransaction.mockResolvedValue(tx())
    renderApp('/financeiro')

    const section = await screen.findByRole('region', { name: 'Contas do mês' })
    await within(section).findByText('Celular')
    expect(within(section).getByText('1 de 2 pagas')).toBeInTheDocument()
    expect(within(section).getByText('paga em 04/12')).toBeInTheDocument()
    expect(within(section).getByText('vence 28/12')).toBeInTheDocument()
    expect(within(section).getByText('A vencer')).toBeInTheDocument()

    await user.click(within(section).getByRole('button', { name: 'Pagar Celular' }))
    await user.click(screen.getByRole('button', { name: 'Marcar como paga' }))
    await waitFor(() =>
      expect(mocked.createTransaction).toHaveBeenCalledWith({
        kind: 'saida',
        amount: 49.9,
        description: 'Celular',
        category: 'Contas',
        occurred_on: TODAY,
        bill_id: 'b1',
        bill_due_on: '2026-12-28',
      }),
    )
    expect(
      await screen.findByText('Conta paga. Uma coisa a menos para lembrar.'),
    ).toBeInTheDocument()

    await user.click(within(section).getByRole('button', { name: 'Desfazer pagamento de Aluguel' }))
    await waitFor(() => expect(mocked.deleteTransaction).toHaveBeenCalledWith('pay'))
  })

  it('cadastra uma conta fixa com o primeiro vencimento a partir de hoje', async () => {
    const user = userEvent.setup()
    mocked.createBill.mockResolvedValue(bill())
    renderApp('/financeiro')

    await user.click(await screen.findByRole('button', { name: 'Cadastrar conta fixa' }))
    const dialog = screen.getByRole('dialog', { name: 'Nova conta fixa' })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Dê um nome à conta.')).toBeInTheDocument()
    expect(within(dialog).getByText('Um dia de 1 a 31.')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Nome'), 'Aluguel')
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '800')
    await user.type(within(dialog).getByLabelText('Vence todo dia'), '31')
    expect(
      within(dialog).getByText('Primeiro vencimento: 31/12. Nos meses mais curtos, no último dia.'),
    ).toBeInTheDocument()
    await user.selectOptions(within(dialog).getByLabelText('Lembrar'), '3')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))

    await waitFor(() =>
      expect(mocked.createBill).toHaveBeenCalledWith({
        name: 'Aluguel',
        amount: 800,
        dueDay: 31,
        category: null,
        installments: null,
        firstDue: '2026-12-31',
        remindDays: 3,
      }),
    )
    expect(
      await screen.findByText('Conta criada. Ela já aparece na agenda todo mês.'),
    ).toBeInTheDocument()
  })

  it('mudar o dia da conta recomeça no próximo vencimento', async () => {
    const user = userEvent.setup()
    mocked.fetchBills.mockResolvedValue([bill()])
    mocked.updateBill.mockResolvedValue(bill())
    renderApp('/financeiro')

    await user.click(await screen.findByRole('button', { name: 'Editar Celular' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar conta fixa' })
    await user.clear(within(dialog).getByLabelText('Vence todo dia'))
    await user.type(within(dialog).getByLabelText('Vence todo dia'), '10')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))

    await waitFor(() =>
      expect(mocked.updateBill).toHaveBeenCalledWith('b1', {
        name: 'Celular',
        amount: 49.9,
        dueDay: 10,
        category: 'Contas',
        installments: null,
        nextDue: '2027-01-10',
      }),
    )
  })

  it('navega entre os meses', async () => {
    const user = userEvent.setup()
    renderApp('/financeiro')

    await user.click(await screen.findByRole('button', { name: 'Próximo mês' }))
    expect(screen.getByText('janeiro de 2027')).toBeInTheDocument()
    await waitFor(() =>
      expect(mocked.fetchTransactions).toHaveBeenCalledWith('2026-08-01', '2027-01-31'),
    )
    await user.click(screen.getByRole('button', { name: 'Voltar para este mês' }))
    expect(screen.getByText('dezembro de 2026')).toBeInTheDocument()
  })

  it('mostra o orçamento de cada categoria com alerta perto e acima do limite', async () => {
    mocked.fetchBudgets.mockResolvedValue([
      budget({ id: 'o1', category: 'Alimentação', monthly_limit: 300, position: 0 }),
      budget({ id: 'o2', category: 'Lazer', monthly_limit: 100, position: 1 }),
      budget({ id: 'o3', category: 'Transporte', monthly_limit: 200, position: 2 }),
    ])
    mocked.fetchTransactions.mockResolvedValue([
      tx({ amount: 250, category: 'Alimentação' }),
      tx({ amount: 130, category: 'Lazer' }),
      tx({ amount: 20, category: 'Transporte' }),
    ])
    renderApp('/financeiro')

    const section = await screen.findByRole('region', { name: 'Orçamento do mês' })
    const food = await within(section).findByRole('listitem', { name: 'Alimentação' })
    expect(food).toHaveTextContent('R$ 250,00 de R$ 300,00')
    expect(food).toHaveTextContent('Ainda cabem R$ 50,00 · 83%')
    expect(within(food).getByText('Perto do limite')).toBeInTheDocument()
    expect(food.querySelector('[data-level]')).toHaveAttribute('data-level', 'perto')

    const fun = within(section).getByRole('listitem', { name: 'Lazer' })
    expect(fun).toHaveTextContent('Passou R$ 30,00 do limite · 130%')
    expect(within(fun).getByText('Acima do limite')).toBeInTheDocument()
    expect(fun.querySelector<HTMLElement>('[data-level]')!.style.width).toBe('100%')

    const transport = within(section).getByRole('listitem', { name: 'Transporte' })
    expect(transport).toHaveTextContent('Ainda cabem R$ 180,00 · 10%')
    expect(within(transport).queryByText(/limite$/)).not.toBeInTheDocument()
  })

  it('cria um orçamento e recusa categoria que já tem um', async () => {
    const user = userEvent.setup()
    mocked.fetchBudgets.mockResolvedValue([budget()])
    mocked.createBudget.mockResolvedValue(budget({ id: 'o2', category: 'Lazer' }))
    renderApp('/financeiro')

    await user.click(await screen.findByRole('button', { name: 'Novo orçamento' }))
    const dialog = screen.getByRole('dialog', { name: 'Novo orçamento' })
    await user.type(within(dialog).getByLabelText('Categoria'), ' alimentação')
    await user.type(within(dialog).getByLabelText('Limite por mês (R$)'), '150')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(
      within(dialog).getByText('Essa categoria já tem orçamento. Edite o que já existe.'),
    ).toBeInTheDocument()
    expect(mocked.createBudget).not.toHaveBeenCalled()

    await user.clear(within(dialog).getByLabelText('Categoria'))
    await user.type(within(dialog).getByLabelText('Categoria'), 'Lazer')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createBudget).toHaveBeenCalledWith({
        category: 'Lazer',
        monthly_limit: 150,
        position: 1,
      }),
    )
    expect(await screen.findByText('Orçamento criado.')).toBeInTheDocument()
  })

  it('edita e exclui um orçamento', async () => {
    const user = userEvent.setup()
    mocked.fetchBudgets.mockResolvedValue([budget()])
    mocked.updateBudget.mockResolvedValue()
    mocked.deleteBudget.mockResolvedValue()
    renderApp('/financeiro')

    await user.click(await screen.findByRole('button', { name: 'Editar orçamento de Alimentação' }))
    let dialog = screen.getByRole('dialog', { name: 'Editar orçamento' })
    const limit = within(dialog).getByLabelText('Limite por mês (R$)')
    expect(limit).toHaveValue('300,00')
    await user.clear(limit)
    await user.type(limit, '350,50')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateBudget).toHaveBeenCalledWith('o1', {
        category: 'Alimentação',
        monthly_limit: 350.5,
      }),
    )

    await user.click(screen.getByRole('button', { name: 'Editar orçamento de Alimentação' }))
    dialog = screen.getByRole('dialog', { name: 'Editar orçamento' })
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    await user.click(
      within(within(dialog).getByRole('group', { name: 'Confirmar exclusão' })).getByRole(
        'button',
        { name: 'Excluir' },
      ),
    )
    await waitFor(() => expect(mocked.deleteBudget).toHaveBeenCalledWith('o1'))
  })

  it('sem orçamento, explica e oferece criar', async () => {
    renderApp('/financeiro')
    const section = await screen.findByRole('region', { name: 'Orçamento do mês' })
    expect(within(section).getByRole('button', { name: 'Criar orçamento' })).toBeInTheDocument()
  })

  it('mostra o progresso da meta a partir dos aportes e o aporte mensal sugerido', async () => {
    mocked.fetchGoals.mockResolvedValue([
      goal(),
      goal({
        id: 'g2',
        name: 'Notebook',
        target_amount: 500,
        target_date: null,
        starting_amount: 0,
        position: 1,
      }),
    ])
    mocked.fetchReserveMovements.mockResolvedValue([
      { goal_id: 'g1', pot_id: null, kind: 'saida', amount: 1500 },
      { goal_id: 'g1', pot_id: null, kind: 'entrada', amount: 500 },
      { goal_id: 'g2', pot_id: null, kind: 'saida', amount: 500 },
    ])
    renderApp('/financeiro?ver=planos')

    const section = await screen.findByRole('region', { name: 'Metas de investimento' })
    const reserve = await within(section).findByRole('listitem', { name: 'Reserva de emergência' })
    expect(reserve).toHaveTextContent('até 31/05/2027')
    expect(reserve).toHaveTextContent('R$ 2.000,00 de R$ 6.000,00')
    // Faltam 4.000 em 6 meses (dezembro a maio).
    expect(reserve).toHaveTextContent(
      'Faltam R$ 4.000,00. Guarde R$ 666,67 por mês até maio de 2027. · 33%',
    )

    const laptop = within(section).getByRole('listitem', { name: 'Notebook' })
    expect(laptop).toHaveTextContent('Meta alcançada. Que conquista! · 100%')
    expect(within(laptop).getByText('Alcançada')).toBeInTheDocument()
  })

  it('cria uma meta, com validação', async () => {
    const user = userEvent.setup()
    mocked.createGoal.mockResolvedValue(goal())
    renderApp('/financeiro?ver=planos')

    const section = await screen.findByRole('region', { name: 'Metas de investimento' })
    await user.click(within(section).getByRole('button', { name: 'Criar meta' }))
    const dialog = screen.getByRole('dialog', { name: 'Nova meta' })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Dê um nome à meta.')).toBeInTheDocument()
    expect(within(dialog).getByText('Quanto você quer juntar?')).toBeInTheDocument()
    expect(mocked.createGoal).not.toHaveBeenCalled()

    await user.type(within(dialog).getByLabelText('Nome'), 'Intercâmbio')
    await user.type(within(dialog).getByLabelText('Valor da meta (R$)'), '12.000,00')
    await user.type(within(dialog).getByLabelText(/Até quando/), '2026-12-01')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Escolha uma data a partir de hoje.')).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText(/Até quando/))
    await user.type(within(dialog).getByLabelText(/Até quando/), '2027-12-31')
    await user.type(within(dialog).getByLabelText(/já tem guardado/), '1.500')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createGoal).toHaveBeenCalledWith({
        name: 'Intercâmbio',
        target_amount: 12000,
        target_date: '2027-12-31',
        starting_amount: 1500,
        position: 0,
      }),
    )
    expect(await screen.findByText('Meta criada. Cada aporte conta.')).toBeInTheDocument()
  })

  it('registra um aporte ligado à meta', async () => {
    const user = userEvent.setup()
    mocked.fetchGoals.mockResolvedValue([goal()])
    mocked.createTransaction.mockResolvedValue(tx())
    renderApp('/financeiro?ver=planos')

    await user.click(
      await screen.findByRole('button', { name: 'Registrar aporte em Reserva de emergência' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Movimentar Reserva de emergência' })
    // Faltam 5.000 em 6 meses.
    expect(dialog).toHaveTextContent('Sugestão para este mês: R$ 833,34.')
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '833,34')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar aporte' }))
    await waitFor(() =>
      expect(mocked.createTransaction).toHaveBeenCalledWith({
        kind: 'saida',
        amount: 833.34,
        description: 'Aporte: Reserva de emergência',
        category: 'Investimento',
        occurred_on: TODAY,
        is_reserve: true,
        goal_id: 'g1',
        pot_id: null,
      }),
    )
    expect(await screen.findByText('Aporte registrado. Mais perto da meta.')).toBeInTheDocument()
    // O progresso recarrega depois do aporte.
    await waitFor(() => expect(mocked.fetchReserveMovements).toHaveBeenCalledTimes(2))
  })

  it('registra um resgate como entrada', async () => {
    const user = userEvent.setup()
    mocked.fetchGoals.mockResolvedValue([goal()])
    mocked.createTransaction.mockResolvedValue(tx())
    renderApp('/financeiro?ver=planos')

    await user.click(
      await screen.findByRole('button', { name: 'Registrar aporte em Reserva de emergência' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Movimentar Reserva de emergência' })
    await user.click(within(dialog).getByRole('radio', { name: 'Resgate' }))
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '200')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar resgate' }))
    await waitFor(() =>
      expect(mocked.createTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'entrada',
          amount: 200,
          description: 'Resgate: Reserva de emergência',
          goal_id: 'g1',
        }),
      ),
    )
  })

  it('liga um lançamento a uma meta pelo formulário de lançamento', async () => {
    const user = userEvent.setup()
    mocked.fetchGoals.mockResolvedValue([goal()])
    mocked.fetchTransactions.mockResolvedValue([
      tx({ id: 't-x', description: 'Tesouro Selic', amount: 300 }),
    ])
    mocked.updateTransaction.mockResolvedValue()
    renderApp('/financeiro')

    await user.click(await screen.findByRole('button', { name: /^Tesouro Selic/ }))
    const dialog = screen.getByRole('dialog', { name: 'Editar lançamento' })
    await user.click(within(dialog).getByRole('radio', { name: 'Reserva' }))
    await user.selectOptions(within(dialog).getByLabelText('Onde'), 'Reserva de emergência')
    expect(dialog).toHaveTextContent('Reserva não conta como entrada nem como saída.')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateTransaction).toHaveBeenCalledWith(
        't-x',
        expect.objectContaining({ kind: 'saida', is_reserve: true, goal_id: 'g1', pot_id: null }),
      ),
    )
  })

  it('edita e exclui uma meta', async () => {
    const user = userEvent.setup()
    mocked.fetchGoals.mockResolvedValue([goal()])
    mocked.updateGoal.mockResolvedValue()
    mocked.deleteGoal.mockResolvedValue()
    renderApp('/financeiro?ver=planos')

    await user.click(
      await screen.findByRole('button', { name: 'Editar meta Reserva de emergência' }),
    )
    let dialog = screen.getByRole('dialog', { name: 'Editar meta' })
    expect(within(dialog).getByLabelText(/já tem guardado/)).toHaveValue('1000,00')
    const target = within(dialog).getByLabelText('Valor da meta (R$)')
    await user.clear(target)
    await user.type(target, '8000')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateGoal).toHaveBeenCalledWith('g1', {
        name: 'Reserva de emergência',
        target_amount: 8000,
        target_date: '2027-05-31',
        starting_amount: 1000,
      }),
    )

    await user.click(screen.getByRole('button', { name: 'Editar meta Reserva de emergência' }))
    dialog = screen.getByRole('dialog', { name: 'Editar meta' })
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    await user.click(
      within(within(dialog).getByRole('group', { name: 'Confirmar exclusão' })).getByRole(
        'button',
        { name: 'Excluir' },
      ),
    )
    await waitFor(() => expect(mocked.deleteGoal).toHaveBeenCalledWith('g1'))
  })

  describe('importar extrato', () => {
    const csv = (text: string, name = 'extrato.csv') => new File([text], name, { type: 'text/csv' })

    const FILE = 'Escolher arquivo CSV ou PDF'

    async function openImport() {
      const user = userEvent.setup()
      renderApp('/financeiro')
      await user.click(await screen.findByRole('button', { name: 'Importar extrato' }))
      return { user, dialog: screen.getByRole('dialog', { name: 'Importar extrato' }) }
    }

    it('mapeia as colunas, mostra a prévia e ignora o que já está registrado', async () => {
      mocked.fetchTransactions.mockImplementation((from) =>
        Promise.resolve(
          from === '2026-11-30'
            ? [tx({ description: 'Mercado', amount: 120.5, occurred_on: '2026-12-05' })]
            : [],
        ),
      )
      mocked.importStatement.mockResolvedValue()
      const { user, dialog } = await openImport()

      await user.upload(
        within(dialog).getByLabelText(FILE),
        csv(
          'Data;Histórico;Valor\n05/12/2026;Mercado;-120,50\n06/12/2026;Salário;3.000,00\n07/12/2026;Uber;-23,40\nxx;Ruim;1',
        ),
      )
      expect(await within(dialog).findByText(/extrato\.csv · 4 linhas/)).toBeInTheDocument()
      expect(within(dialog).getByLabelText('Data')).toHaveDisplayValue('Data')
      expect(within(dialog).getByLabelText('Descrição')).toHaveDisplayValue('Histórico')
      expect(within(dialog).getByLabelText('Valor')).toHaveDisplayValue('Valor')

      expect(
        await within(dialog).findByText(/2 novos · 1 já registrado · 1 com problema/),
      ).toBeInTheDocument()
      expect(mocked.fetchTransactions).toHaveBeenCalledWith('2026-11-30', '2026-12-12')
      expect(within(dialog).getByText('Linha 5: Data não reconhecida')).toBeInTheDocument()
      const duplicate = within(dialog).getByRole('checkbox', {
        name: 'Importar Mercado, R$ 120,50 em 05/12',
      })
      expect(duplicate).not.toBeChecked()

      await user.click(within(dialog).getByRole('button', { name: 'Importar 2 lançamentos' }))
      await waitFor(() =>
        expect(mocked.importStatement).toHaveBeenCalledWith(
          null,
          [
            {
              type: 'lancamento',
              kind: 'entrada',
              amount: 3000,
              description: 'Salário',
              category: null,
              occurred_on: '2026-12-06',
              notes: null,
              external_id: null,
            },
            expect.objectContaining({ kind: 'saida', amount: 23.4, description: 'Uber' }),
          ],
          [],
        ),
      )
      expect(await screen.findByText('2 lançamentos importados.')).toBeInTheDocument()
      expect(screen.queryByRole('dialog', { name: 'Importar extrato' })).not.toBeInTheDocument()
    })

    it('deixa escolher colunas, incluir um duplicado e inverter o sinal', async () => {
      mocked.fetchTransactions.mockResolvedValue([
        tx({ description: 'Livraria', amount: 50, occurred_on: '2026-12-10', kind: 'entrada' }),
      ])
      mocked.importStatement.mockResolvedValue()
      const { user, dialog } = await openImport()

      // Fatura sem cabeçalho e com gastos positivos.
      await user.upload(within(dialog).getByLabelText(FILE), csv('10/12/2026,Livraria,50.00,Lazer'))
      await within(dialog).findByText(/1 linha/)
      expect(within(dialog).getByLabelText('A primeira linha é o cabeçalho')).not.toBeChecked()
      await user.selectOptions(within(dialog).getByLabelText(/Categoria/), 'Coluna 4 (ex.: Lazer)')
      expect(await within(dialog).findByText(/0 novos · 1 já registrado/)).toBeInTheDocument()

      await user.click(
        within(dialog).getByLabelText(
          'Os gastos aparecem como valores positivos (comum em fatura de cartão)',
        ),
      )
      expect(await within(dialog).findByText(/1 novo · 0 já registrados/)).toBeInTheDocument()
      await user.click(within(dialog).getByRole('button', { name: 'Importar 1 lançamento' }))
      await waitFor(() =>
        expect(mocked.importStatement).toHaveBeenCalledWith(
          null,
          [expect.objectContaining({ kind: 'saida', amount: 50, category: 'Lazer' })],
          [],
        ),
      )
    })

    it('importa um duplicado quando a pessoa marca', async () => {
      mocked.fetchTransactions.mockResolvedValue([
        tx({ description: 'Café', amount: 8, occurred_on: '2026-12-06' }),
      ])
      mocked.importStatement.mockResolvedValue()
      const { user, dialog } = await openImport()
      await user.upload(
        within(dialog).getByLabelText(FILE),
        csv('Data;Descrição;Valor\n06/12/2026;Café;-8,00'),
      )
      const box = await within(dialog).findByRole('checkbox', {
        name: 'Importar Café, R$ 8,00 em 06/12',
      })
      expect(within(dialog).getByRole('button', { name: 'Importar 0 lançamentos' })).toBeDisabled()
      await user.click(box)
      await user.click(within(dialog).getByRole('button', { name: 'Importar 1 lançamento' }))
      await waitFor(() => expect(mocked.importStatement).toHaveBeenCalledTimes(1))
    })

    it('avisa quando o arquivo não serve e quando a importação falha', async () => {
      mocked.importStatement.mockRejectedValue(new Error('rede'))
      const { user, dialog } = await openImport()

      await user.upload(within(dialog).getByLabelText(FILE), csv(''))
      expect(await within(dialog).findByRole('alert')).toHaveTextContent('O arquivo está vazio.')

      await user.upload(
        within(dialog).getByLabelText(FILE),
        csv('Data;Descrição;Valor\n06/12/2026;Café;-8,00'),
      )
      await user.click(await within(dialog).findByRole('button', { name: 'Importar 1 lançamento' }))
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'Não deu para importar agora. Nada foi salvo; tente de novo.',
      )
    })

    it('mostra o que cada linha vira, corrige o que já estava e deixa escolher', async () => {
      const bank = { user_id: 'u', starting_amount: 0, starting_on: '2026-12-01' }
      const stamps = { created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' }
      mocked.fetchAccounts.mockResolvedValue([
        { ...bank, ...stamps, id: 'mp', name: 'Mercado Pago', is_default: true },
        { ...bank, ...stamps, id: 'nu', name: 'Nubank', is_default: false },
      ])
      mocked.fetchPots.mockResolvedValue([
        { ...stamps, id: 'p1', user_id: 'u', name: 'Viagem', starting_amount: 100, position: 0 },
      ])
      mocked.fetchBills.mockResolvedValue([
        bill({ id: 'fn', name: 'Fatura Nubank', card_id: 'c1', due_day: 18, category: null }),
      ])
      const wrong = tx({
        amount: 300,
        description: 'Pagamento de fatura',
        occurred_on: '2026-12-09',
      })
      mocked.fetchTransactions.mockResolvedValue([wrong])
      mocked.importStatement.mockResolvedValue()
      const { user, dialog } = await openImport()
      await user.upload(
        within(dialog).getByLabelText(FILE),
        csv(
          'Data,Valor,Identificador,Descrição\n09/12/2026,-300.00,op1,Pagamento de fatura\n10/12/2026,-50.00,op2,Dinheiro reservado Viagem\n11/12/2026,-70.00,op3,Pix enviado Lívia Exemplo',
          'NU_123.csv',
        ),
      )
      expect(await within(dialog).findByLabelText('Conta deste extrato')).toHaveDisplayValue(
        'Nubank',
      )
      expect(within(dialog).getByLabelText('Seu nome no extrato')).toHaveValue('Lívia Exemplo')
      expect(
        await within(dialog).findByText(/1 para corrigir · 1 esperando sua escolha/),
      ).toBeInTheDocument()
      expect(
        within(dialog).getByLabelText('Fatura de Pagamento de fatura, 09/12'),
      ).toHaveDisplayValue('Fatura Nubank · dezembro de 2026')
      expect(within(dialog).getByText('Viagem: de R$ 100,00 para R$ 150,00')).toBeInTheDocument()

      const own = within(dialog).getByRole('checkbox', { name: /Importar Pix enviado/ })
      expect(own).toBeDisabled()
      expect(within(dialog).getByText('Escolha a outra conta.')).toBeInTheDocument()
      await user.selectOptions(
        within(dialog).getByLabelText('Outra conta de Pix enviado Lívia Exemplo, 11/12'),
        'Mercado Pago',
      )
      expect(own).toBeChecked()

      await user.selectOptions(
        within(dialog).getByLabelText('Tipo de Dinheiro reservado Viagem, 10/12'),
        'Saída',
      )
      expect(within(dialog).queryByText(/Viagem: de/)).not.toBeInTheDocument()

      await user.click(within(dialog).getByRole('button', { name: 'Importar 3 lançamentos' }))
      await waitFor(() =>
        expect(mocked.importStatement).toHaveBeenCalledWith(
          'nu',
          [
            expect.objectContaining({
              type: 'fatura',
              external_id: 'op1',
              bill_id: 'fn',
              bill_due_on: '2026-12-18',
            }),
            expect.objectContaining({ type: 'lancamento', external_id: 'op2' }),
            expect.objectContaining({ type: 'transferencia', other_account_id: 'mp' }),
          ],
          [wrong.id],
        ),
      )
    })

    it('lê o PDF, já com o nome e a conta', async () => {
      vi.mocked(readStatementPdf).mockResolvedValueOnce({
        holder: 'Luna Exemplo da Silva',
        rows: [
          ['Data', 'Descrição', 'Identificador', 'Valor', 'Saldo'],
          ['05-12-2026', 'Pagamento Mercado', '111', 'R$ -28,00', 'R$ 2,00'],
        ],
      })
      const { user, dialog } = await openImport()
      await user.upload(
        within(dialog).getByLabelText(FILE),
        new File(['%PDF'], 'extrato.pdf', { type: 'application/pdf' }),
      )
      expect(
        await within(dialog).findByRole('button', { name: 'Importar 1 lançamento' }),
      ).toBeEnabled()
      expect(within(dialog).queryByRole('group', { name: 'Colunas' })).not.toBeInTheDocument()

      vi.mocked(readStatementPdf).mockRejectedValueOnce(new Error('Este PDF tem senha.'))
      await user.upload(
        within(dialog).getByLabelText('Trocar arquivo'),
        new File(['%PDF'], 'extrato.pdf', { type: 'application/pdf' }),
      )
      expect(await within(dialog).findByRole('alert')).toHaveTextContent('Este PDF tem senha.')
    })
  })
})
