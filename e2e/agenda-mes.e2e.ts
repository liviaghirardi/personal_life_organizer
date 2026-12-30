import AxeBuilder from '@axe-core/playwright'
import { day, fillGoogle } from './dados.ts'
import { expect, showTheme, test } from './fixtures.ts'

test('mostra o mês inteiro e abre um dia pelo teclado', async ({ page, signIn, db }, info) => {
  await fillGoogle(db)
  const today = day(0)
  const { error } = await db.from('items').insert([
    {
      title: 'Estudar para o concurso',
      area: 'estudos',
      kind: 'evento',
      date: today,
      start_time: '19:00',
      rrule: 'FREQ=DAILY',
    },
    { title: 'Comprar presente de aniversário', area: 'geral', kind: 'tarefa', date: today },
  ])
  expect(error).toBeNull()
  await signIn()

  await page.goto('/agenda')
  await page.getByRole('button', { name: 'Mês', exact: true }).click()
  // Dois do LUNÉ e três do Google: dois não cabem na célula.
  const cell = page.getByRole('button', { name: /\(hoje\), 5 itens/ })
  await expect(cell).toContainText('+2')

  for (const theme of ['claro', 'escuro'] as const) {
    await showTheme(page, theme)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await info.attach(`mes-${theme}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    })
  }

  await cell.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: /\(hoje\)/ })
  await expect(dialog.getByRole('link', { name: /Almoço de família/ })).toBeVisible()
  await expect(
    dialog.getByRole('button', { name: /Estudar para o concurso 19h.*repete/ }),
  ).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await info.attach('dia', { body: await page.screenshot(), contentType: 'image/png' })
  await page.keyboard.press('Escape')
  await expect(cell).toBeFocused()

  // A escolha continua ao voltar para a tela.
  await page.goto('/')
  await page.goto('/agenda')
  await expect(page.getByRole('table')).toBeVisible()
  await page.getByRole('button', { name: 'Próximo mês' }).click()
  await expect(page).toHaveURL(/\?mes=\d{4}-\d{2}$/)
  await expect(page.getByRole('button', { name: /15 de .*, 1 item/ })).toBeVisible()
})
