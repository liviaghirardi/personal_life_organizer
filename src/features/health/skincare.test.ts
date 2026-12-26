import type { ShoppingItem, SkincareCheck, SkincareProduct, SkincareStep } from '../../lib/db'
import { fullDate } from './doctors'
import {
  effectiveExpiry,
  expiryLabel,
  productsInUse,
  shoppingName,
  stepsOfRoutine,
  summarizeProduct,
} from './skincare'

const TODAY = '2026-12-30'

function product(overrides: Partial<SkincareProduct> = {}): SkincareProduct {
  return {
    id: 'p1',
    user_id: 'u',
    name: 'Protetor solar',
    brand: null,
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

const check = (step_id: string, day = TODAY): SkincareCheck => ({
  step_id,
  day,
  user_id: 'u',
  created_at: '',
})

describe('skincare', () => {
  it('rotina em ordem, com o que foi feito hoje', () => {
    const day = stepsOfRoutine(
      [
        step({ id: 'b', name: 'Protetor', position: 2 }),
        step({ id: 'a', name: 'Limpeza', position: 0 }),
        step({ id: 'c', name: 'Retinol', routine: 'noite' }),
      ],
      [check('a'), check('b', '2026-12-29')],
      'manha',
      TODAY,
    )
    expect(day.map((d) => [d.step.name, d.done])).toEqual([
      ['Limpeza', true],
      ['Protetor', false],
    ])
  })

  it('validade efetiva: a mais cedo entre a impressa e a abertura + prazo', () => {
    expect(effectiveExpiry({ expires_on: null, opened_on: null, pao_months: 12 })).toBeNull()
    expect(effectiveExpiry({ expires_on: '2027-12-31', opened_on: null, pao_months: 12 })).toBe(
      '2027-12-31',
    )
    expect(effectiveExpiry({ expires_on: null, opened_on: '2026-08-31', pao_months: 6 })).toBe(
      '2027-02-28',
    )
    expect(
      effectiveExpiry({ expires_on: '2027-01-10', opened_on: '2026-10-01', pao_months: 12 }),
    ).toBe('2027-01-10')
    expect(
      effectiveExpiry({ expires_on: '2028-01-10', opened_on: '2026-10-01', pao_months: 6 }),
    ).toBe('2027-04-01')
  })

  it('alerta de vencendo, vencido e acabando', () => {
    const soon = summarizeProduct(product({ expires_on: '2027-01-15' }), TODAY)
    expect(soon.daysLeft).toBe(16)
    expect(soon.alerts).toEqual(['vencendo'])
    expect(expiryLabel(soon, fullDate)).toBe('Vence em 16 dias')

    const late = summarizeProduct(
      product({ opened_on: '2026-06-01', pao_months: 6, running_low: true }),
      TODAY,
    )
    expect(late.alerts).toEqual(['vencido', 'acabando'])
    expect(expiryLabel(late, fullDate)).toBe('Venceu há 29 dias')

    const fine = summarizeProduct(product({ expires_on: '2027-06-01' }), TODAY)
    expect(fine.alerts).toEqual([])
    expect(expiryLabel(fine, fullDate)).toBe('Vence em 01/06/2027')
    expect(expiryLabel(summarizeProduct(product({ expires_on: TODAY }), TODAY), fullDate)).toBe(
      'Vence hoje',
    )
    expect(expiryLabel(summarizeProduct(product(), TODAY), fullDate)).toBeNull()
  })

  it('produtos em uso: sem os que acabaram, alertas primeiro, com o item da lista', () => {
    const shopping: ShoppingItem[] = [
      {
        id: 'l1',
        user_id: 'u',
        name: 'Sérum',
        quantity: null,
        category: 'Skincare',
        checked_at: null,
        skincare_product_id: 'p3',
        source: 'skincare',
        meal_id: null,
        position: 0,
        created_at: '',
        updated_at: '',
      },
    ]
    const list = productsInUse(
      [
        product({ id: 'p1', name: 'Hidratante', expires_on: '2027-09-01' }),
        product({ id: 'p2', name: 'Tônico', finished_on: '2026-12-01' }),
        product({ id: 'p3', name: 'Sérum', running_low: true }),
        product({ id: 'p4', name: 'Protetor', expires_on: '2027-01-05' }),
        product({ id: 'p5', name: 'Máscara', expires_on: '2026-12-01' }),
      ],
      TODAY,
      shopping,
    )
    expect(list.map((s) => s.product.name)).toEqual(['Máscara', 'Protetor', 'Sérum', 'Hidratante'])
    expect(list.find((s) => s.product.id === 'p3')?.shopping?.id).toBe('l1')
    expect(list.find((s) => s.product.id === 'p1')?.shopping).toBeNull()
  })

  it('nome na lista de compras leva a marca', () => {
    expect(shoppingName({ name: 'Protetor', brand: 'Marca X' })).toBe('Protetor (Marca X)')
    expect(shoppingName({ name: 'Protetor', brand: null })).toBe('Protetor')
  })
})
