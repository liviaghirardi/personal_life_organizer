import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './fixtures.ts'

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
