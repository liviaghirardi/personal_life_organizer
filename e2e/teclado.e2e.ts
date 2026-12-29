import type { Locator, Page } from '@playwright/test'
import { expect, saved, test } from './fixtures.ts'

/** Anda com Tab até o elemento, como faria quem não usa mouse. */
async function tabTo(page: Page, target: Locator, max = 60) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    if (await target.evaluate((el) => el === el.ownerDocument.activeElement)) return
  }
  throw new Error(`O Tab não chegou em ${target.toString()}`)
}

test('dá para criar e marcar um hábito só com o teclado', async ({ page, signIn }) => {
  await signIn()
  await page.reload()
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { level: 1 })).toBeVisible()

  // O primeiro Tab oferece pular o menu.
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Pular para o conteúdo' })
  await expect(skip).toBeFocused()
  await expect(skip).toBeInViewport()
  await page.keyboard.press('Enter')
  await expect(main).toBeFocused()

  await page.goto('/mais')
  await tabTo(page, main.getByRole('link', { name: 'Hábitos' }))
  await page.keyboard.press('Enter')
  // A tela nova recebe o foco e o título da aba diz onde a pessoa está.
  await expect(page.getByRole('main', { name: 'Hábitos' })).toBeFocused()
  await expect(page).toHaveTitle('Hábitos · LUNÉ')

  const create = page.getByRole('button', { name: 'Criar o primeiro hábito' })
  await expect(create).toBeVisible()
  await tabTo(page, create)
  await page.keyboard.press('Enter')
  const editor = page.getByRole('dialog', { name: 'Novo item' })
  await expect(editor).toBeVisible()

  // O foco fica dentro da janela; Esc fecha e devolve para o botão.
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab')
    expect(await editor.evaluate((el) => el.contains(el.ownerDocument.activeElement))).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(editor).toBeHidden()
  await expect(create).toBeFocused()

  await page.keyboard.press('Enter')
  await tabTo(page, editor.getByLabel('Nome'))
  await page.keyboard.type('Alongar')
  await page.keyboard.press('Enter')
  await expect(editor).toBeHidden()

  const today = page.getByRole('checkbox', { name: /^Alongar, .+ \(hoje\)$/ })
  await expect(today).toBeVisible()
  await tabTo(page, today)
  const completed = saved(page, 'item_completions')
  await page.keyboard.press('Space')
  await expect(today).toBeChecked()
  await completed
})
