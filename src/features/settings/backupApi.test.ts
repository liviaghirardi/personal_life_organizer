import { fetchModule } from './backupApi'

const { from, ranges } = vi.hoisted(() => ({ from: vi.fn(), ranges: [] as [string, number][] }))
vi.mock('../../lib/supabase', () => ({ supabase: { from } }))

/** Servidor que devolve no máximo `max` linhas por pedido. */
function serve(tables: Record<string, Record<string, unknown>[]>, max: number) {
  from.mockImplementation((table: string) => {
    const query = {
      select: () => query,
      order: () => query,
      range: (start: number) => {
        ranges.push([table, start])
        const all = tables[table] ?? []
        return Promise.resolve({
          data: all.slice(start, start + max).map((r) => ({ ...r })),
          count: all.length,
          error: null,
        })
      },
    }
    return query
  })
}

beforeEach(() => {
  ranges.length = 0
})

it('lê todas as páginas, mesmo se o servidor devolver menos que o pedido', async () => {
  const shopping_items = Array.from({ length: 5 }, (_, i) => ({ id: `s${i}`, meal_id: 'm' }))
  serve({ shopping_items, meals: [{ id: 'm', name: 'Almoço' }] }, 2)
  const data = await fetchModule('compras')
  expect(data.shopping_items).toHaveLength(5)
  expect(data.meals).toEqual([{ id: 'm', name: 'Almoço' }])
  expect(ranges.filter(([t]) => t === 'shopping_items').map(([, s]) => s)).toEqual([0, 2, 4])
})

it('um erro em qualquer tabela interrompe a cópia', async () => {
  const query = {
    select: () => query,
    order: () => query,
    range: () => Promise.resolve({ data: null, count: null, error: new Error('x') }),
  }
  from.mockReturnValue(query)
  await expect(fetchModule('compras')).rejects.toThrow('x')
})
