import AxeBuilder from '@axe-core/playwright'
import { day } from './dados.ts'
import { expect, test } from './fixtures.ts'

/** Dia 1 do mês, tantos meses depois deste. */
function month(offset: number) {
  const [year, month1] = day(0).split('-').map(Number)
  return new Date(Date.UTC(year!, month1! - 1 + offset, 1)).toISOString().slice(0, 10)
}

for (const theme of ['claro', 'escuro'] as const) {
  test(`painel do cartão: tocar filtra a tela, tema ${theme}`, async ({
    page,
    signIn,
    db,
    session,
  }, info) => {
    const card = async (p_name: string, p_credit_limit?: number) => {
      // Fecha no dia 31 e vence no 10: a fatura em aberto vence no mês que vem.
      const { data, error } = await db.rpc('create_credit_card', {
        p_name,
        p_closing_day: 31,
        p_due_day: 10,
        p_first_due: `${month(1).slice(0, 8)}10`,
        p_credit_limit,
      })
      if (error) throw error
      return data.id
    }
    const roxo = await card('Roxo', 3000)
    const azul = await card('Azul')
    const buy = (
      card_id: string,
      description: string,
      category: string | null,
      amount: number,
      first: number,
      installments = 1,
      kind = 'compra',
    ) => ({
      card_id,
      description,
      category,
      amount,
      installments,
      kind,
      first_invoice: month(first),
    })
    const { error } = await db
      .from('card_purchases')
      .insert([
        buy(roxo, 'Notebook', 'Compras', 2400, -1, 8),
        buy(roxo, 'Supermercado Bom Preço da Vila Esperança', 'Alimentação', 320.4, 1),
        buy(roxo, 'Uber', 'Transporte', 24.9, 1),
        buy(azul, 'UBER', 'Transporte', 18.3, 1),
        buy(azul, 'Farmácia', 'Saúde', 62, 1),
        buy(azul, 'Cinema', 'Lazer', 44, 1),
        buy(azul, 'Curso', 'Estudos', 89.9, 1),
        buy(azul, 'Presente', null, 70, 1),
        buy(azul, 'Cashback', null, -12.5, 1, 1, 'cashback'),
        buy(roxo, 'Mercado', 'Alimentação', 510, 0),
        buy(roxo, 'Mercado', 'Alimentação', 430, -2),
      ])
    expect(error).toBeNull()
    await db.from('profiles').update({ theme }).eq('id', session.user.id)
    await signIn()

    await page.goto('/financeiro/cartoes')
    const purchases = page.getByRole('region', { name: 'Compras' })
    await expect(purchases).toContainText('9 itens')
    await page.waitForLoadState('networkidle')
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    const main = page.locator('main')
    expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    const shot = async (name: string) => {
      const size = page.viewportSize()!
      await page.setViewportSize({ width: size.width, height: 2600 })
      await info.attach(name, { body: await page.screenshot(), contentType: 'image/png' })
      await page.setViewportSize(size)
    }
    await shot('painel')

    const categories = page.getByRole('region', { name: 'Por categoria' })
    await categories.getByRole('button', { name: 'Ver todos (7)' }).click()
    await categories.getByRole('button', { name: /^Transporte/ }).click()
    await expect(purchases).toContainText('2 itens · R$ 43,20')
    const history = page.getByRole('region', { name: 'Evolução das faturas: Transporte' })
    await history.getByRole('button').first().click()
    await expect(purchases).toContainText('Nada de Transporte')
    await purchases.getByRole('button', { name: 'Tirar o filtro Transporte' }).click()

    await page.getByRole('group', { name: 'Cartão' }).getByRole('button', { name: 'Azul' }).click()
    await expect(page.getByRole('region', { name: 'Roxo' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Voltar para a fatura atual' }).click()
    await expect(purchases).toContainText('6 itens')
  })
}
