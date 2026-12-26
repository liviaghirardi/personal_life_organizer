import type { ShoppingItem } from '../../lib/db'
import { capitalize, parseIngredients, sortPending } from './shopping'

const item = (overrides: Partial<ShoppingItem>): ShoppingItem => ({
  id: 'x',
  user_id: 'u',
  name: 'Leite',
  quantity: null,
  category: null,
  checked_at: null,
  skincare_product_id: null,
  source: 'avulso',
  meal_id: null,
  position: 0,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '',
  ...overrides,
})

describe('parseIngredients', () => {
  it('separa por vírgula, ponto e vírgula, quebra de linha, "e" e "+"', () => {
    expect(parseIngredients('fruta, iogurte e granola')).toEqual(['fruta', 'iogurte', 'granola'])
    expect(parseIngredients('arroz; feijão\nfrango + salada.')).toEqual([
      'arroz',
      'feijão',
      'frango',
      'salada',
    ])
  })

  it('não quebra palavras que têm "e" no meio e ignora repetidos e vazios', () => {
    expect(parseIngredients('pão de queijo, , Pão de queijo, ovo E café')).toEqual([
      'pão de queijo',
      'ovo',
      'café',
    ])
  })

  it('sem texto, sem ingredientes', () => {
    expect(parseIngredients(null)).toEqual([])
    expect(parseIngredients('   ')).toEqual([])
  })
})

describe('capitalize', () => {
  it('só a primeira letra', () => {
    expect(capitalize('iogurte grego')).toBe('Iogurte grego')
    expect(capitalize('')).toBe('')
  })
})

describe('sortPending', () => {
  it('por posição e depois por ordem de criação', () => {
    const list = [
      item({ id: 'c', position: 1 }),
      item({ id: 'b', created_at: '2026-12-02T00:00:00Z' }),
      item({ id: 'a', created_at: '2026-12-01T00:00:00Z' }),
    ]
    expect(sortPending(list).map((i) => i.id)).toEqual(['a', 'b', 'c'])
  })
})
