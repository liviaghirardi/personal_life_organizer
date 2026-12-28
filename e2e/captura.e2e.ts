import { expect, saved, test } from './fixtures.ts'

test('anota pelo botão + e transforma a captura em tarefa', async ({ page, signIn }) => {
  await signIn()

  await page.getByRole('button', { name: 'Anotar rapidinho' }).click()
  const capture = page.getByRole('dialog', { name: 'Anotar rapidinho' })
  await capture.getByLabel('O que você quer lembrar?').fill('Entregar o trabalho de IHC')
  const captured = saved(page, 'inbox')
  await capture.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Anotado na caixa de entrada.')).toBeVisible()
  await captured

  await page.goto('/caixa-de-entrada')
  const card = page.getByRole('listitem').filter({ hasText: 'Entregar o trabalho de IHC' })
  await card.getByRole('button', { name: 'Organizar' }).click()

  const form = page.getByRole('form', { name: 'Organizar captura' })
  await expect(form.getByLabel('Nome')).toHaveValue('Entregar o trabalho de IHC')
  await form.getByLabel('Área').selectOption({ label: 'Estudos' })
  const today = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'))
  await form.getByLabel('Dia').fill(today)
  await form.getByRole('button', { name: 'Transformar em tarefa' }).click()

  await expect(page.getByText('Virou tarefa em Estudos.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Tudo organizado por aqui' })).toBeVisible()

  // Saiu da caixa de entrada e entrou no dia de hoje.
  await page.goto('/')
  await expect(
    page.getByRole('region', { name: 'Hoje' }).getByText('Entregar o trabalho de IHC'),
  ).toBeVisible()
})
