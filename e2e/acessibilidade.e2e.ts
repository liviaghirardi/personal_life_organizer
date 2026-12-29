/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { fillEverything } from './dados.ts'
import { expect, test } from './fixtures.ts'

/** Problemas da tela aberta, um por linha: regra e elemento. */
async function problems(page: Page, theme: 'claro' | 'escuro' = 'claro'): Promise<string[]> {
  const axe = new AxeBuilder({ page })
  // O tema escuro só troca as cores: o resto já foi conferido no claro.
  if (theme === 'escuro') axe.withRules(['color-contrast'])
  else axe.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
  const { violations } = await axe.analyze()
  const found = violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 160)} (${n.any[0]?.message ?? v.help})`),
  )
  // Nada pode sair pelos lados: rolar a tela inteira na horizontal é proibido.
  const extra = await page.evaluate(() =>
    Math.max(
      ...[document.documentElement, ...document.querySelectorAll('main')].map(
        (el) => el.scrollWidth - el.clientWidth,
      ),
    ),
  )
  if (extra > 0) found.push(`largura: a tela passa ${extra}px da borda`)
  return found
}

// Divididas em partes para rodarem ao mesmo tempo.
const PARTS = 4

for (const theme of ['claro', 'escuro'] as const) {
  for (let part = 0; part < PARTS; part++) {
    test(`telas acessíveis e sem estourar a largura: tema ${theme}, parte ${part + 1}`, async ({
      page,
      signIn,
      db,
      session,
    }) => {
      test.setTimeout(90_000)
      const screens = await fillEverything(db)
      const { error } = await db.from('profiles').update({ theme }).eq('id', session.user.id)
      if (error) throw error
      await signIn()

      for (const screen of screens.filter((_, i) => i % PARTS === part)) {
        await page.goto(screen)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await page.waitForLoadState('networkidle')
        await expect(page.getByText(/^(Carregando|Abrindo) .*…$/)).toHaveCount(0)
        const html = page.locator('html')
        if (theme === 'escuro') await expect(html).toHaveAttribute('data-theme', 'escuro')
        else await expect(html).not.toHaveAttribute('data-theme')
        expect.soft(await problems(page, theme), screen.replace(/[0-9a-f-]{36}/, ':id')).toEqual([])
      }
    })
  }
}

/** Tela, botão que abre e título da janela. */
const DIALOGS = [
  ['/', 'Anotar rapidinho', 'Anotar rapidinho'],
  ['/habitos', 'Novo hábito', 'Novo item'],
  ['/estudos', 'Nova disciplina', 'Nova disciplina'],
  ['/estudos?aba=concursos', 'Novo concurso', 'Novo concurso'],
  ['/projetos', 'Novo projeto', 'Novo projeto'],
  ['/metas', 'Nova meta do ano', 'Nova meta'],
] as const

for (const theme of ['claro', 'escuro'] as const) {
  test(`janelas acessíveis e sem estourar a largura: tema ${theme}`, async ({
    page,
    signIn,
    db,
    session,
  }) => {
    test.setTimeout(90_000)
    const { error } = await db.from('profiles').update({ theme }).eq('id', session.user.id)
    if (error) throw error
    await signIn()
    for (const [screen, button, title] of DIALOGS) {
      await page.goto(screen)
      await page.getByRole('button', { name: button }).first().click()
      const dialog = page.getByRole('dialog', { name: title })
      await expect(dialog).toBeVisible()
      const extra = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)
      expect.soft(extra, `largura de ${title}`).toBeLessThanOrEqual(0)
      expect.soft(await problems(page, theme), title).toEqual([])
    }
  })
}

test('a tela de login é acessível', async ({ page }) => {
  await page.goto('/entrar')
  await expect(page.getByRole('button', { name: 'Entrar com Google' })).toBeVisible()
  expect(await problems(page)).toEqual([])
})
