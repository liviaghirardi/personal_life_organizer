import type { WishlistItem } from '../../lib/db'
import { normalizeUrl, purchasedItems, safeUrl, storeName, wishlistProgress } from './wishlist'

const item = (overrides: Partial<WishlistItem>): WishlistItem => ({
  id: 'w',
  user_id: 'u',
  name: 'Tênis',
  price: 400,
  url: null,
  priority: 'media',
  saved_amount: 0,
  goal_id: null,
  notes: null,
  position: 0,
  purchased_at: null,
  transaction_id: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '',
  ...overrides,
})

describe('wishlistProgress', () => {
  it('usa o valor anotado ou o da meta ligada, e diz quanto falta', () => {
    const [manual, linked] = wishlistProgress(
      [
        item({ id: 'a', saved_amount: 150.5 }),
        item({ id: 'b', price: 3000, goal_id: 'g1', saved_amount: 999, position: 1 }),
      ],
      [{ goal: { id: 'g1', name: 'Notebook' }, saved: 3200 }],
    )
    expect(manual).toMatchObject({ saved: 150.5, remaining: 249.5, ready: false, goalName: null })
    expect(manual.ratio).toBeCloseTo(0.37625)
    expect(linked).toMatchObject({ saved: 3200, remaining: 0, ratio: 1, ready: true })
    expect(linked.goalName).toBe('Notebook')
  })

  it('meta que sumiu: usa o valor anotado; resgate maior que o guardado não fica negativo', () => {
    const [gone, negative] = wishlistProgress(
      [
        item({ id: 'a', goal_id: 'x', saved_amount: 50 }),
        item({ id: 'b', goal_id: 'g1', position: 1 }),
      ],
      [{ goal: { id: 'g1', name: 'Meta' }, saved: -20 }],
    )
    expect(gone.saved).toBe(50)
    expect(negative).toMatchObject({ saved: 0, remaining: 400, ratio: 0 })
  })

  it('por prioridade e depois pela posição, sem os comprados', () => {
    const list = wishlistProgress(
      [
        item({ id: 'baixa', priority: 'baixa' }),
        item({ id: 'media2', position: 2 }),
        item({ id: 'media1', position: 1 }),
        item({ id: 'alta', priority: 'alta', position: 9 }),
        item({ id: 'comprado', priority: 'alta', purchased_at: '2026-12-20T00:00:00Z' }),
      ],
      [],
    )
    expect(list.map((p) => p.item.id)).toEqual(['alta', 'media1', 'media2', 'baixa'])
  })
})

describe('purchasedItems', () => {
  it('do mais recente para o mais antigo', () => {
    const list = purchasedItems([
      item({ id: 'a', purchased_at: '2026-12-01T00:00:00Z' }),
      item({ id: 'b' }),
      item({ id: 'c', purchased_at: '2026-12-20T00:00:00Z' }),
    ])
    expect(list.map((i) => i.id)).toEqual(['c', 'a'])
  })
})

describe('links', () => {
  it('só http(s) vira link', () => {
    expect(safeUrl('https://loja.com/x')).toBe('https://loja.com/x')
    expect(safeUrl('javascript:alert(1)')).toBeNull()
    expect(safeUrl('data:text/html,oi')).toBeNull()
    expect(safeUrl(null)).toBeNull()
  })

  it('completa o https:// e recusa o que não é endereço', () => {
    expect(normalizeUrl('loja.com.br/tenis')).toBe('https://loja.com.br/tenis')
    expect(normalizeUrl('  http://loja.com  ')).toBe('http://loja.com/')
    expect(normalizeUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeUrl('não é link')).toBeNull()
    expect(normalizeUrl('tenis')).toBeNull()
    expect(normalizeUrl('')).toBeNull()
  })

  it('nome da loja sem www', () => {
    expect(storeName('https://www.loja.com.br/tenis')).toBe('loja.com.br')
  })
})
