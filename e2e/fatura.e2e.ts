import { AxeBuilder, expect, showTheme, test } from './fixtures.ts'

const FILE = `date,title,amount
2026-12-04,Padaria Lua,"12,50"
2026-12-03,Uber - NuPay,"20,00"
2026-11-20,Loja Sol - NuPay - Parcela 1/3,"90,00"
2026-11-20,Estorno de Loja Sol - NuPay,"- 90,00"
2026-11-14,Livraria Mar - Parcela 2/3,"30,00"
2026-11-12,Cashback do mês,"-5,00"`

test('importa a fatura do cartão, e de novo sem duplicar', async ({ page, signIn, db }, info) => {
  const created = await db.rpc('create_credit_card', {
    p_name: 'Cartão roxo',
    p_closing_day: 9,
    p_due_day: 18,
    p_first_due: '2027-01-18',
  })
  expect(created.error).toBeNull()
  await signIn()

  const openImport = async () => {
    await page.goto('/financeiro/cartoes')
    await page.getByRole('button', { name: 'Importar fatura de Cartão roxo' }).click()
    const dialog = page.getByRole('dialog', { name: 'Importar fatura: Cartão roxo' })
    await dialog.getByLabel('Escolher arquivo CSV').setInputFiles({
      name: 'fatura.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(FILE),
    })
    return dialog
  }

  let dialog = await openImport()
  await expect(dialog.getByText('Os dois batem.')).toBeVisible()
  await expect(dialog.getByLabel('Fatura que vence em')).toHaveValue('2026-12')
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await info.attach('previa', { body: await page.screenshot(), contentType: 'image/png' })
  await dialog.getByRole('button', { name: 'Importar 4 itens' }).click()

  const card = page.getByRole('region', { name: 'Cartão roxo' })
  await expect(card).toContainText('R$ 57,50')
  const bought = page.getByRole('region', { name: 'Compras' })
  await expect(bought).toContainText('parcela 2 de 3')
  await expect(bought).toContainText('Cashback')
  await info.attach('fatura', { body: await page.screenshot(), contentType: 'image/png' })

  dialog = await openImport()
  await expect(dialog.getByText('Os dois batem.')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Importar 0 itens' })).toBeDisabled()
})

test('parcelas quitadas juntas entram no lugar das compras repetidas', async ({
  page,
  signIn,
  db,
}, info) => {
  const created = await db.rpc('create_credit_card', {
    p_name: 'Cartão azul',
    p_closing_day: 9,
    p_due_day: 18,
    p_first_due: '2027-01-18',
  })
  expect(created.error).toBeNull()
  const { data: cards } = await db.from('credit_cards').select('id').eq('name', 'Cartão azul')
  const rows = ['2026-12-01', '2026-11-01', '2026-10-01', '2026-09-01'].map((first_invoice) => ({
    card_id: cards![0].id,
    description: 'Loja Azul',
    category: 'Casa',
    amount: 100,
    installments: 4,
    purchased_on: '2026-10-13',
    first_invoice,
  }))
  expect((await db.from('card_purchases').insert(rows)).error).toBeNull()
  await signIn()

  await page.goto('/financeiro/cartoes')
  await page.getByRole('button', { name: 'Importar fatura de Cartão azul' }).click()
  const dialog = page.getByRole('dialog', { name: 'Importar fatura: Cartão azul' })
  await dialog.getByLabel('Escolher arquivo CSV').setInputFiles({
    name: 'fatura.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      `date,title,amount\n2026-12-04,Padaria Lua,"12,50"\n${[1, 2, 3, 4]
        .map((n) => `2026-10-13,Loja Azul - Parcela ${n}/4,"25,00"`)
        .join('\n')}`,
    ),
  })
  await expect(dialog.getByText('Os dois batem.')).toBeVisible()
  await expect(dialog.getByText('parcelas 1 a 4, pagas juntas')).toBeVisible()
  await expect(dialog.getByText(/Entra no lugar de 4 compras parceladas/)).toBeVisible()
  for (const theme of ['claro', 'escuro'] as const) {
    await showTheme(page, theme)
    await dialog.getByText(/Entra no lugar de 4/).scrollIntoViewIfNeeded()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await info.attach(`quitadas-${theme}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    })
  }
  await dialog.getByRole('button', { name: 'Importar 2 itens' }).click()
  await expect(page.getByRole('region', { name: 'Cartão azul' })).toContainText('R$ 112,50')

  const { data } = await db
    .from('card_purchases')
    .select('amount, installments, category')
    .eq('description', 'Loja Azul')
  expect(data).toEqual([{ amount: 100, installments: 1, category: 'Casa' }])
})
