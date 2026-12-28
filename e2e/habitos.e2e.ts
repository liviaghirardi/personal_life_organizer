import { expect, saved, test } from './fixtures.ts'

test('cria um hábito e marca o dia de hoje', async ({ page, signIn }) => {
  await signIn()
  await page.goto('/habitos')

  await page.getByRole('button', { name: 'Criar o primeiro hábito' }).click()
  const editor = page.getByRole('dialog', { name: 'Novo item' })
  await editor.getByLabel('Nome').fill('Beber água')
  await editor.getByRole('button', { name: 'Salvar' }).click()
  await expect(editor).toBeHidden()

  const today = page.getByRole('checkbox', { name: /^Beber água, .+ \(hoje\)$/ })
  await expect(today).not.toBeChecked()
  const completed = saved(page, 'item_completions')
  await today.click()
  await expect(today).toBeChecked()
  await completed

  await page.reload()
  await expect(today).toBeChecked()
})
