import AxeBuilder from '@axe-core/playwright'
import { day } from './dados.ts'
import { expect, test } from './fixtures.ts'

/** Dia 1 do mês, tantos meses depois deste. */
function month(offset: number) {
  const [year, month1] = day(0).split('-').map(Number)
  return new Date(Date.UTC(year!, month1! - 1 + offset, 1)).toISOString().slice(0, 10)
}

for (const theme of ['claro', 'escuro'] as const) {
  test(`painel do Financeiro: tocar filtra a tela, tema ${theme}`, async ({
    page,
    signIn,
    db,
    session,
  }, info) => {
    const card = await db.rpc('create_credit_card', {
      p_name: 'Roxo',
      p_closing_day: 31,
      p_due_day: 10,
      p_first_due: `${month(1).slice(0, 8)}10`,
      p_credit_limit: 3000,
    })
    expect(card.error).toBeNull()
    const buy = (
      description: string,
      category: string | null,
      amount: number,
      offset: number,
      installments = 1,
    ) => ({
      card_id: card.data!.id,
      description,
      category,
      amount,
      installments,
      purchased_on: month(offset),
      first_invoice: month(offset + 1),
    })
    const spent = (description: string, category: string, amount: number, offset: number) => ({
      kind: 'saida' as const,
      description,
      category,
      amount,
      occurred_on: month(offset),
    })
    const results = await Promise.all([
      db
        .from('card_purchases')
        .insert([
          buy('Notebook', 'Compras', 2400, -2, 8),
          buy('Supermercado Bom Preço da Vila Esperança', 'Alimentação', 320.4, 0),
          buy('Farmácia', 'Saúde', 62, 0),
          buy('Presente', null, 70, 0),
          buy('Mercado', 'Alimentação', 510, -1),
          buy('Mercado', 'Alimentação', 430, -3),
        ]),
      db
        .from('transactions')
        .insert([
          { ...spent('Salário', 'Salário', 3500, 0), kind: 'entrada' as const },
          spent('Feira', 'Alimentação', 45.6, 0),
          spent('Ônibus', 'Transporte', 120, 0),
          spent('Ônibus', 'Transporte', 110, -1),
        ]),
      db.from('budgets').insert([
        { category: 'Alimentação', monthly_limit: 400 },
        { category: 'Lazer', monthly_limit: 150 },
      ]),
      db.from('savings_pots').insert({ name: 'Emergência', starting_amount: 500 }),
      db.from('profiles').update({ theme }).eq('id', session.user.id),
    ])
    for (const r of results) expect(r.error).toBeNull()
    await signIn()

    await page.goto('/financeiro')
    const spending = page.getByRole('region', { name: /^Gastos de/ })
    await expect(spending).toContainText('R$ 918,00')
    await expect(spending).toContainText('R$ 752,40 no cartão e R$ 165,60 na conta')
    await page.waitForLoadState('networkidle')
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    const main = page.locator('main')
    const width = page.viewportSize()!
    const noOverflow = async () =>
      expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    await noOverflow()
    await page.setViewportSize({ width: Math.min(width.width, 1280), height: 2700 })
    await info.attach('mes', { body: await page.screenshot(), contentType: 'image/png' })
    await page.setViewportSize({ width: 360, height: 740 })
    await noOverflow()
    await page.setViewportSize(width)

    const list = page.getByRole('region', { name: 'Últimos gastos' })
    await page
      .getByRole('region', { name: 'Por categoria' })
      .getByRole('button', { name: /^Alimentação/ })
      .click()
    await expect(list.getByRole('listitem')).toHaveCount(2)
    await expect(spending).toContainText('R$ 366,00')
    const budgets = page.getByRole('region', { name: 'Orçamento do mês' })
    await expect(budgets.getByRole('listitem')).toHaveCount(1)
    // O mesmo total no painel e no orçamento.
    await expect(budgets).toContainText('R$ 366,00 de R$ 400,00')

    const history = page.getByRole('region', { name: 'Mês a mês: Alimentação' })
    await expect(history.getByRole('button')).toHaveCount(4)
    await history.getByRole('button').nth(2).click()
    await expect(spending).toContainText('R$ 510,00')
    await expect(list.getByRole('listitem')).toHaveCount(1)
    await page.getByRole('button', { name: 'Tirar o filtro Alimentação' }).click()
    await expect(list.getByRole('listitem')).toHaveCount(3)

    await page.getByRole('link', { name: 'Contas e metas' }).click()
    await expect(page.getByRole('region', { name: 'Metas de investimento' })).toBeVisible()
    await expect(spending).toHaveCount(0)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  })
}
