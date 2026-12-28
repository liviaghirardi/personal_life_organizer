import { expect, test } from './fixtures.ts'

test('cria uma página no caderno e o texto fica salvo', async ({ page, signIn }) => {
  await signIn()
  await page.goto('/estudos')

  await page.getByRole('button', { name: 'Nova disciplina' }).click()
  const form = page.getByRole('dialog', { name: 'Nova disciplina' })
  await form.getByLabel('Nome').fill('Banco de Dados')
  await form.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Banco de Dados' })).toBeVisible()

  await page.getByRole('button', { name: 'Nova página' }).click()
  await page.getByLabel('Título da página').fill('Aula 1')
  const content = page.getByRole('textbox', { name: 'Conteúdo de Aula 1' })
  await content.click()
  await content.pressSequentially('Chave primária identifica cada linha.')
  await expect(page.getByText('Salvo', { exact: true })).toBeVisible()

  await page.reload()
  await expect(page.getByLabel('Título da página')).toHaveValue('Aula 1')
  await expect(content).toContainText('Chave primária identifica cada linha.')
  await expect(
    page.getByRole('navigation', { name: 'Páginas do caderno' }).getByText('Aula 1'),
  ).toBeVisible()
})
