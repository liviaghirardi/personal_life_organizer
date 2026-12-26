import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ShoppingItem, SkincareCheck, SkincareProduct, SkincareStep } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as shoppingApi from '../shopping/api'
import * as api from './api'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
vi.mock('../shopping/api')
const mocked = vi.mocked(api)
const shopping = vi.mocked(shoppingApi)

// Quarta-feira, 30/12/2026.
const TODAY = '2026-12-30'

function product(overrides: Partial<SkincareProduct> = {}): SkincareProduct {
  return {
    id: 'p1',
    user_id: 'u',
    name: 'Protetor solar',
    brand: 'Marca X',
    opened_on: null,
    pao_months: null,
    expires_on: null,
    running_low: false,
    finished_on: null,
    notes: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

function step(overrides: Partial<SkincareStep> = {}): SkincareStep {
  return {
    id: 's1',
    user_id: 'u',
    routine: 'manha',
    name: 'Limpeza',
    product_id: null,
    position: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

const listItem = (overrides: Partial<ShoppingItem> = {}): ShoppingItem => ({
  id: 'l1',
  user_id: 'u',
  name: 'Protetor solar (Marca X)',
  quantity: null,
  category: 'Skincare',
  checked_at: null,
  skincare_product_id: 'p1',
  source: 'skincare',
  meal_id: null,
  position: 0,
  created_at: '',
  updated_at: '',
  ...overrides,
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 30, 10, 0))
  mocked.fetchMeals.mockResolvedValue([])
  mocked.fetchDietSettings.mockResolvedValue(null)
  mocked.fetchMealChecks.mockResolvedValue([])
  mocked.fetchWaterDays.mockResolvedValue([])
  mocked.fetchWorkoutExercises.mockResolvedValue([])
  mocked.fetchWorkoutSets.mockResolvedValue([])
  mocked.fetchDoctors.mockResolvedValue([])
  mocked.fetchSkincareProducts.mockResolvedValue([])
  mocked.fetchSkincareSteps.mockResolvedValue([])
  mocked.fetchSkincareChecks.mockResolvedValue([])
  shopping.fetchPendingShopping.mockResolvedValue([])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  vi.mocked(itemsApi).fetchCompletions.mockResolvedValue([])
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
})
afterEach(() => vi.useRealTimers())

const section = () => screen.findByRole('region', { name: 'Skincare' })

describe('Saúde: skincare', () => {
  it('sem nada, explica as rotinas e os produtos', async () => {
    renderApp('/saude')
    const s = await section()
    expect(
      await within(s).findByText('Monte a rotina da manhã, passo a passo.'),
    ).toBeInTheDocument()
    expect(within(s).getByText('Monte a rotina da noite, passo a passo.')).toBeInTheDocument()
    expect(within(s).getByText(/Anote quando abriu cada produto/)).toBeInTheDocument()
    expect(mocked.fetchSkincareChecks).toHaveBeenCalledWith(TODAY)
  })

  it('checklist da manhã e da noite, marcando e desmarcando', async () => {
    const user = userEvent.setup()
    mocked.fetchSkincareSteps.mockResolvedValue([
      step({ id: 's1', name: 'Limpeza', position: 0 }),
      step({ id: 's2', name: 'Protetor', position: 1 }),
      step({ id: 's3', name: 'Limpeza', routine: 'noite' }),
    ])
    let checks: SkincareCheck[] = [{ step_id: 's1', day: TODAY, user_id: 'u', created_at: '' }]
    mocked.fetchSkincareChecks.mockImplementation(() => Promise.resolve(checks))
    mocked.checkSkincareStep.mockImplementation((id, day) => {
      checks = [...checks, { step_id: id, day, user_id: 'u', created_at: '' }]
      return Promise.resolve()
    })
    mocked.uncheckSkincareStep.mockImplementation((id) => {
      checks = checks.filter((c) => c.step_id !== id)
      return Promise.resolve()
    })
    renderApp('/saude')

    const s = await section()
    const morning = await within(s).findByRole('group', { name: 'Manhã' })
    expect(within(morning).getByText('1 de 2')).toBeInTheDocument()
    await user.click(within(morning).getByRole('checkbox', { name: 'Protetor (manhã)' }))
    await waitFor(() => expect(mocked.checkSkincareStep).toHaveBeenCalledWith('s2', TODAY))
    expect(await within(morning).findByText('2 de 2')).toBeInTheDocument()

    const night = within(s).getByRole('group', { name: 'Noite' })
    expect(within(night).getByRole('checkbox', { name: 'Limpeza (noite)' })).not.toBeChecked()
    await user.click(within(morning).getByRole('checkbox', { name: 'Limpeza (manhã)' }))
    await waitFor(() => expect(mocked.uncheckSkincareStep).toHaveBeenCalledWith('s1', TODAY))
  })

  it('cria um passo na rotina da noite, com produto', async () => {
    const user = userEvent.setup()
    mocked.fetchSkincareProducts.mockResolvedValue([
      product({ id: 'p9', name: 'Retinol', brand: null }),
    ])
    mocked.createSkincareStep.mockResolvedValue(step())
    renderApp('/saude')

    const s = await section()
    await user.click(
      await within(s).findByRole('button', { name: 'Novo passo na rotina da noite' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Novo passo' })
    expect(within(dialog).getByLabelText('Rotina')).toHaveDisplayValue('Noite')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Dê um nome ao passo.')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Passo'), 'Retinol')
    await user.selectOptions(within(dialog).getByLabelText(/Produto/), 'Retinol')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createSkincareStep).toHaveBeenCalledWith({
        name: 'Retinol',
        routine: 'noite',
        product_id: 'p9',
        position: 0,
      }),
    )
  })

  it('cadastra um produto com abertura e prazo, e mostra a validade', async () => {
    const user = userEvent.setup()
    mocked.createSkincareProduct.mockResolvedValue(product())
    renderApp('/saude')

    const s = await section()
    await user.click(await within(s).findByRole('button', { name: 'Novo produto' }))
    const dialog = screen.getByRole('dialog', { name: 'Novo produto' })
    await user.type(within(dialog).getByLabelText('Produto'), 'Sérum de vitamina C')
    await user.type(within(dialog).getByLabelText(/Aberto em/), '2027-01-05')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('A abertura não pode ser no futuro.')).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText(/Aberto em/))
    await user.type(within(dialog).getByLabelText(/Aberto em/), '2026-12-01')
    await user.type(within(dialog).getByLabelText(/Usar em até/), '3')
    await user.type(within(dialog).getByLabelText(/Validade/), '2027-12-31')
    expect(dialog).toHaveTextContent('Vale até 01/03/2027')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createSkincareProduct).toHaveBeenCalledWith({
        name: 'Sérum de vitamina C',
        brand: null,
        opened_on: '2026-12-01',
        pao_months: 3,
        expires_on: '2027-12-31',
        running_low: false,
        notes: null,
      }),
    )
  })

  it('alerta de vencendo, vencido e acabando, com os que pedem atenção primeiro', async () => {
    mocked.fetchSkincareProducts.mockResolvedValue([
      product({ id: 'p1', name: 'Hidratante', brand: null, expires_on: '2027-08-01' }),
      product({ id: 'p2', name: 'Protetor solar', expires_on: '2027-01-10' }),
      product({ id: 'p3', name: 'Máscara', brand: null, opened_on: '2026-05-01', pao_months: 6 }),
      product({ id: 'p4', name: 'Sérum', brand: null, running_low: true }),
      product({ id: 'p5', name: 'Tônico', brand: null, finished_on: '2026-12-01' }),
    ])
    renderApp('/saude')

    const s = await section()
    const items = await within(s).findAllByRole('listitem', {
      name: /^(Hidratante|Protetor solar|Máscara|Sérum|Tônico)$/,
    })
    expect(items.map((li) => li.getAttribute('aria-label'))).toEqual([
      'Máscara',
      'Protetor solar',
      'Sérum',
      'Hidratante',
    ])
    expect(within(s).getByText('3 produtos pedem atenção')).toBeInTheDocument()
    const mask = within(s).getByRole('listitem', { name: 'Máscara' })
    expect(mask).toHaveTextContent('aberto em 01/05/2026 · Venceu há 59 dias')
    expect(within(mask).getByText('Vencido')).toBeInTheDocument()
    const sunscreen = within(s).getByRole('listitem', { name: 'Protetor solar' })
    expect(sunscreen).toHaveTextContent('Marca X · Vence em 11 dias')
    expect(within(sunscreen).getByText('Vencendo')).toBeInTheDocument()
    expect(
      within(within(s).getByRole('listitem', { name: 'Sérum' })).getByText('Acabando'),
    ).toBeInTheDocument()
  })

  it('põe o produto na lista de compras e tira de novo', async () => {
    const user = userEvent.setup()
    mocked.fetchSkincareProducts.mockResolvedValue([product({ running_low: true })])
    let list: ShoppingItem[] = []
    shopping.fetchPendingShopping.mockImplementation(() => Promise.resolve(list))
    shopping.createShoppingItem.mockImplementation((values) => {
      list = [listItem({ name: values.name })]
      return Promise.resolve(list[0])
    })
    shopping.deleteShoppingItem.mockImplementation(() => {
      list = []
      return Promise.resolve()
    })
    renderApp('/saude')

    const s = await section()
    await user.click(
      await within(s).findByRole('button', { name: 'Pôr Protetor solar na lista de compras' }),
    )
    await waitFor(() =>
      expect(shopping.createShoppingItem).toHaveBeenCalledWith({
        id: expect.any(String),
        name: 'Protetor solar (Marca X)',
        category: 'Skincare',
        source: 'skincare',
        skincare_product_id: 'p1',
      }),
    )
    expect(await screen.findByText('Na lista de compras.')).toBeInTheDocument()
    const remove = await within(s).findByRole('button', {
      name: 'Tirar Protetor solar da lista de compras',
    })
    await user.click(remove)
    await waitFor(() => expect(shopping.deleteShoppingItem).toHaveBeenCalledWith('l1'))
    expect(
      await within(s).findByRole('button', { name: 'Pôr Protetor solar na lista de compras' }),
    ).toBeInTheDocument()
  })

  it('marca um produto como acabado', async () => {
    const user = userEvent.setup()
    mocked.fetchSkincareProducts.mockResolvedValue([product()])
    mocked.updateSkincareProduct.mockResolvedValue()
    renderApp('/saude')

    await user.click(await screen.findByRole('button', { name: 'Editar Protetor solar' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar produto' })
    await user.click(within(dialog).getByRole('button', { name: 'Acabou' }))
    await waitFor(() =>
      expect(mocked.updateSkincareProduct).toHaveBeenCalledWith(
        'p1',
        expect.objectContaining({ finished_on: TODAY }),
      ),
    )
    expect(await screen.findByText('Produto marcado como acabado.')).toBeInTheDocument()
  })
})
