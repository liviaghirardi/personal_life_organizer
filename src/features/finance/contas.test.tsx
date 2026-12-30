import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { RecurringBillWithItem, Transaction } from '../../lib/db'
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
const iptu = (date = '2026-12-30') =>
  bill({
    id: 'b2',
    name: 'IPTU',
    amount: 600,
    due_day: null,
    item: { id: 'i2', date, rrule: null, archived_at: null },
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

const region = (name: string) => screen.findByRole('region', { name })
const stat = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement!

describe('Contas a pagar', () => {
  it('mostra totais, vencimentos do mês, atrasados e a lista de contas fixas', async () => {
    mocked.fetchBills.mockResolvedValue([
      bill(),
      iptu(),
      bill({
        id: 'b3',
        name: 'Conserto',
        due_day: null,
        item: { id: 'i3', date: '2026-11-10', rrule: null, archived_at: null },
      }),
    ])
    mocked.fetchBillPayments.mockResolvedValue([
      tx({ id: 'pg', amount: 55, bill_id: 'b1', bill_due_on: '2026-12-28' }),
    ])
    renderApp('/financeiro/contas')
    const month = within(await region('Vencem neste mês'))
    expect(month.getAllByRole('listitem')).toHaveLength(2)
    expect(stat('Falta pagar')).toHaveTextContent('R$ 600,00')
    expect(stat('Já pago')).toHaveTextContent('R$ 55,00')
    expect(
      within(await region('Em aberto de meses anteriores')).getByText('Conserto'),
    ).toBeInTheDocument()
    const fixed = await region('Contas fixas')
    expect(within(fixed).getAllByRole('listitem')).toHaveLength(1)
    expect(fixed).toHaveTextContent('Todo dia 28 · Contas')
    expect(fixed).toHaveTextContent('R$ 49,90 por mês')
  })

  describe('conta fixa que já foi paga', () => {
    async function fill(user: ReturnType<typeof userEvent.setup>) {
      renderApp('/financeiro/contas')
      await user.click(await screen.findByRole('button', { name: 'Conta fixa' }))
      const dialog = within(screen.getByRole('dialog', { name: 'Nova conta fixa' }))
      await user.type(dialog.getByLabelText('Nome'), 'Internet')
      await user.type(dialog.getByLabelText('Valor (R$)'), '99,90')
      // Dia 10 já passou: sem o pagamento, começaria em janeiro.
      await user.type(dialog.getByLabelText('Vence todo dia'), '10')
      expect(dialog.getByText('Primeiro vencimento: 10/01.')).toBeInTheDocument()
      await user.click(dialog.getByRole('checkbox', { name: 'Já paguei a de dezembro' }))
      expect(dialog.getByText('Primeiro vencimento: 10/12.')).toBeInTheDocument()
      return dialog
    }
    const created = bill({ id: 'novo', name: 'Internet', amount: 99.9, due_day: 10 })

    it('começa neste mês, com o pagamento registrado', async () => {
      const user = userEvent.setup()
      mocked.createBill.mockResolvedValue(created)
      const dialog = await fill(user)
      await user.type(dialog.getByLabelText('Valor pago (R$)'), 'abc')
      await user.click(dialog.getByRole('button', { name: 'Salvar' }))
      expect(dialog.getByText('Use um valor como 49,90.')).toBeInTheDocument()
      expect(mocked.createBill).not.toHaveBeenCalled()

      // Vazio, vale o valor da conta.
      await user.clear(dialog.getByLabelText('Valor pago (R$)'))
      await user.clear(dialog.getByLabelText('Pago em'))
      await user.type(dialog.getByLabelText('Pago em'), '2026-12-09')
      await user.click(dialog.getByRole('button', { name: 'Salvar' }))
      expect(await screen.findByText('Conta criada, com dezembro já pago.')).toBeInTheDocument()
      expect(mocked.createBill.mock.calls[0][0]).toMatchObject({ firstDue: '2026-12-10' })
      expect(mocked.createTransaction).toHaveBeenCalledExactlyOnceWith({
        kind: 'saida',
        amount: 99.9,
        description: 'Internet',
        category: 'Contas',
        occurred_on: '2026-12-09',
        bill_id: 'novo',
        bill_due_on: '2026-12-10',
      })
    })

    it('se só o pagamento falhar, avisa e não cria a conta de novo', async () => {
      const user = userEvent.setup()
      mocked.createBill.mockResolvedValue(created)
      mocked.createTransaction.mockRejectedValue(new Error('x'))
      const dialog = await fill(user)
      await user.click(dialog.getByRole('button', { name: 'Salvar' }))
      expect(await screen.findByText(/o pagamento não foi salvo/)).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(mocked.createBill).toHaveBeenCalledOnce()
    })
  })

  describe('conta parcelada', () => {
    const carne = (last = '2027-07-01') =>
      bill({
        id: 'c1',
        name: 'Sofá',
        amount: 150,
        installments: 10,
        last_installment: last,
        item: {
          id: 'i9',
          date: '2026-10-28',
          rrule: `FREQ=MONTHLY;BYMONTHDAY=28;UNTIL=${last.slice(0, 7).replace('-', '')}28`,
          archived_at: null,
        },
      })
    const pay = (due: string) => tx({ id: due, amount: 150, bill_id: 'c1', bill_due_on: due })

    it('cria o carnê já em andamento', async () => {
      const user = userEvent.setup()
      mocked.createBill.mockResolvedValue(carne())
      renderApp('/financeiro/contas')
      await user.click(await screen.findByRole('button', { name: 'Conta fixa' }))
      const dialog = within(screen.getByRole('dialog', { name: 'Nova conta fixa' }))
      await user.type(dialog.getByLabelText('Nome'), 'Sofá')
      await user.type(dialog.getByLabelText('Vence todo dia'), '10')
      await user.click(dialog.getByRole('checkbox', { name: /É parcelada e tem fim/ }))
      await user.type(dialog.getByLabelText('Valor da parcela (R$)'), '150')
      await user.click(dialog.getByRole('button', { name: 'Salvar' }))
      expect(dialog.getByText('De 2 a 480.')).toBeInTheDocument()
      await user.type(dialog.getByLabelText('Total de parcelas'), '10')
      const number = dialog.getByLabelText('Número da parcela de janeiro')
      await user.clear(number)
      await user.type(number, '11')
      await user.click(dialog.getByRole('button', { name: 'Salvar' }))
      expect(dialog.getByText('Um número até o total.')).toBeInTheDocument()
      await user.clear(number)
      await user.type(number, '4')
      expect(
        dialog.getByText('A última vence em 10/07/2027. Total do parcelamento: R$ 1.500,00.'),
      ).toBeInTheDocument()
      await user.click(dialog.getByRole('button', { name: 'Salvar' }))
      await waitFor(() =>
        expect(mocked.createBill.mock.calls[0]?.[0]).toMatchObject({
          amount: 150,
          firstDue: '2027-01-10',
          installments: { total: 10, last: '2027-07-01' },
        }),
      )
    })

    it('mudar o dia segue da próxima parcela, sem mudar o fim', async () => {
      const user = userEvent.setup()
      mocked.fetchBills.mockResolvedValue([carne()])
      mocked.fetchBillPayments.mockResolvedValue([pay('2026-11-28'), pay('2026-10-28')])
      mocked.updateBill.mockResolvedValue(carne())
      renderApp('/financeiro/contas')
      const fixed = await region('Contas fixas')
      expect(fixed).toHaveTextContent('Parcela 3 de 10 · até julho de 2027')
      await user.click(within(fixed).getByRole('button', { name: 'Editar cadastro de Sofá' }))
      const dialog = within(screen.getByRole('dialog', { name: 'Editar conta fixa' }))
      expect(dialog.getByLabelText('Número da parcela de dezembro')).toHaveValue('3')
      // O dia 5 já passou, mas a parcela de dezembro continua devida.
      await user.clear(dialog.getByLabelText('Vence todo dia'))
      await user.type(dialog.getByLabelText('Vence todo dia'), '5')
      await user.click(dialog.getByRole('button', { name: 'Salvar' }))
      await waitFor(() =>
        expect(mocked.updateBill).toHaveBeenCalledWith(
          'c1',
          expect.objectContaining({
            dueDay: 5,
            nextDue: '2026-12-05',
            installments: { total: 10, last: '2027-07-01' },
          }),
        ),
      )
    })

    it('sai da lista quando acaba; no último mês, avisa', async () => {
      mocked.fetchBills.mockResolvedValue([
        carne('2026-12-01'),
        { ...carne('2026-11-01'), id: 'c2', name: 'Cama' },
      ])
      renderApp('/financeiro/contas')
      const fixed = await region('Contas fixas')
      expect(within(fixed).getAllByRole('listitem')).toHaveLength(1)
      expect(fixed).toHaveTextContent('Última parcela (10 de 10), em dezembro de 2026')
      expect(fixed).toHaveTextContent('R$ 150,00 por mês')
    })

    it('a do cartão aparece à parte e não soma duas vezes', async () => {
      mocked.fetchBills.mockResolvedValue([
        bill(),
        bill({ id: 'f1', name: 'Fatura Roxo', amount: 0, card_id: 'k1' }),
      ])
      mocked.fetchCardPurchases.mockResolvedValue([
        {
          id: 'p1',
          user_id: 'u',
          card_id: 'k1',
          description: 'Notebook',
          category: null,
          amount: 1200,
          installments: 12,
          kind: 'compra',
          purchased_on: '2026-10-01',
          first_invoice: '2026-11-01',
          last_invoice: '2027-10-01',
          created_at: '',
          updated_at: '',
        },
      ])
      renderApp('/financeiro/contas')
      const fixed = await region('Contas fixas')
      const list = within(fixed).getByRole('list', { name: 'Parcelas no cartão' })
      expect(list).toHaveTextContent('Parcela 2 de 12 · até outubro de 2027 · Fatura Roxo')
      expect(list).toHaveTextContent('R$ 100,00')
      expect(fixed).toHaveTextContent('R$ 49,90 por mês')
      expect(fixed).toHaveTextContent('R$ 100,00 em dezembro, já dentro das faturas.')
      // No mês: a conta e a fatura, uma vez cada.
      expect(stat('Total do mês')).toHaveTextContent('R$ 149,90')
      expect(within(list).getByRole('link', { name: 'Ver na fatura: Notebook' })).toHaveAttribute(
        'href',
        '/financeiro/cartoes?mes=2026-12',
      )
    })
  })

  it('cria um gasto variável com data prevista', async () => {
    const user = userEvent.setup()
    mocked.createOneOffBill.mockResolvedValue(iptu())
    renderApp('/financeiro/contas')
    await user.click(await screen.findByRole('button', { name: 'Gasto variável' }))
    const dialog = screen.getByRole('dialog', { name: 'Novo gasto variável' })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Escolha o vencimento.')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Nome'), 'IPTU')
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '600')
    await user.type(within(dialog).getByLabelText('Vencimento'), '2027-02-10')
    await user.type(within(dialog).getByLabelText(/Data prevista/), '2027-02-05')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createOneOffBill).toHaveBeenCalledWith({
        name: 'IPTU',
        amount: 600,
        dueOn: '2027-02-10',
        category: null,
        remindDays: 1,
        plannedOn: '2027-02-05',
      }),
    )
  })

  it('paga com outro valor e outro dia', async () => {
    const user = userEvent.setup()
    mocked.fetchBills.mockResolvedValue([bill()])
    renderApp('/financeiro/contas')
    await user.click(await screen.findByRole('button', { name: 'Pagar Celular' }))
    const dialog = screen.getByRole('dialog', { name: 'Pagar Celular' })
    const amount = within(dialog).getByLabelText('Valor pago (R$)')
    expect(amount).toHaveValue('49,90')
    await user.clear(amount)
    await user.type(amount, '52,30')
    await user.clear(within(dialog).getByLabelText('Pago em'))
    await user.type(within(dialog).getByLabelText('Pago em'), '2026-12-20')
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como paga' }))
    await waitFor(() =>
      expect(mocked.createTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 52.3,
          occurred_on: '2026-12-20',
          bill_id: 'b1',
          bill_due_on: '2026-12-28',
        }),
      ),
    )
  })

  it('marca, avisa e tira a data prevista', async () => {
    const user = userEvent.setup()
    mocked.fetchBills.mockResolvedValue([bill(), iptu()])
    mocked.fetchBillPlans.mockResolvedValue([
      {
        id: 'p',
        user_id: 'u',
        bill_id: 'b2',
        due_on: '2026-12-30',
        planned_on: '2026-12-26',
        created_at: '',
        updated_at: '',
      },
    ])
    renderApp('/financeiro/contas')
    await user.click(
      await screen.findByRole('button', { name: 'Data prevista para pagar Celular' }),
    )
    let dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Data prevista'), '2026-12-29')
    expect(dialog).toHaveTextContent('Fica depois do vencimento.')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.saveBillPlan).toHaveBeenCalledWith({
        bill_id: 'b1',
        due_on: '2026-12-28',
        planned_on: '2026-12-29',
      }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByText(/vence 30\/12 · pagar em 26\/12/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Data prevista para pagar IPTU' }))
    dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Tirar a data' }))
    await waitFor(() =>
      expect(mocked.deleteBillPlan).toHaveBeenCalledWith({ bill_id: 'b2', due_on: '2026-12-30' }),
    )
  })

  it('edita um gasto variável; pago, a data fica travada', async () => {
    const user = userEvent.setup()
    mocked.fetchBills.mockResolvedValue([iptu()])
    mocked.fetchBillPayments.mockResolvedValue([tx({ bill_id: 'b2', bill_due_on: '2026-12-30' })])
    mocked.updateOneOffBill.mockResolvedValue(iptu())
    renderApp('/financeiro/contas')
    await user.click(await screen.findByRole('button', { name: 'Editar IPTU' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar gasto variável' })
    expect(within(dialog).getByLabelText('Vencimento')).toBeDisabled()
    await user.type(within(dialog).getByLabelText('Nome'), ' 2027')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateOneOffBill).toHaveBeenCalledWith(
        'b2',
        expect.objectContaining({ name: 'IPTU 2027', dueOn: '2026-12-30' }),
      ),
    )
  })

  it('o Financeiro leva para a página no mesmo mês', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/financeiro?mes=2027-01')
    await user.click(await screen.findByRole('link', { name: 'Ver contas a pagar' }))
    expect(await screen.findByRole('heading', { name: 'Contas a pagar' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?mes=2027-01')
  })
})
