import { expect, test } from './fixtures.ts'

test('entra com o Google e volta para a tela que tinha pedido', async ({ page }) => {
  await page.goto('/habitos')
  await expect(page).toHaveURL(/\/entrar\?voltar=%2Fhabitos$/)

  await page.getByRole('button', { name: 'Entrar com Google' }).click()
  const title = page.getByRole('heading', { name: 'Pequenos passos, todos os dias' })
  await expect(title).toBeVisible()
  await expect(page).toHaveURL(/\/habitos#?$/)

  // Continua dentro ao abrir de novo.
  await page.reload()
  await expect(title).toBeVisible()
})
