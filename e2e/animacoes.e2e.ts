import type { Page } from '@playwright/test'
import { expect, saved, showTheme, test } from './fixtures.ts'

const star = (page: Page) => page.locator('.celebration-star')

/** Conta as estrelas que passaram pela tela: elas somem rápido demais para conferir depois. */
async function countStars(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { stars: number }
    w.stars = 0
    new MutationObserver((changes) => {
      for (const c of changes)
        for (const n of c.addedNodes)
          if (n instanceof Element && n.matches('.celebration-star')) w.stars++
    }).observe(document.body, { childList: true })
  })
  return () => page.evaluate(() => (window as unknown as { stars: number }).stars)
}

async function habitToday(page: Page) {
  await page.goto('/habitos')
  await page.getByRole('button', { name: 'Criar o primeiro hábito' }).click()
  const editor = page.getByRole('dialog', { name: 'Novo item' })
  await editor.getByLabel('Nome').fill('Beber água')
  await editor.getByRole('button', { name: 'Salvar' }).click()
  await expect(editor).toBeHidden()
  return page.getByRole('checkbox', { name: /^Beber água, .+ \(hoje\)$/ })
}

test('concluir solta uma estrela, desmarcar não', async ({ page, signIn }, info) => {
  await signIn()
  const today = await habitToday(page)
  const stars = await countStars(page)

  for (const theme of ['claro', 'escuro'] as const) {
    await showTheme(page, theme)
    const before = await stars()
    const done = saved(page, 'item_completions')
    await today.click()
    await expect(today).toBeChecked()
    await done
    expect(await stars()).toBe(before + 1)
    await expect(star(page)).toHaveCount(0)

    const undone = saved(page, 'item_completions', 'DELETE')
    await today.click()
    await expect(today).not.toBeChecked()
    await undone
    expect(await stars()).toBe(before + 1)

    // Para a foto: a estrela parada no meio do caminho.
    await today.evaluate((el) => {
      ;(el as HTMLElement).click()
      for (const a of document.getAnimations()) {
        if (!(a instanceof CSSAnimation)) continue
        a.pause()
        a.currentTime = 350
      }
    })
    await expect(star(page)).toBeVisible()
    await info.attach(`estrela-${theme}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    })
    await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()))
    await expect(star(page)).toHaveCount(0)
    const cleared = saved(page, 'item_completions', 'DELETE')
    await today.click()
    await cleared
  }

  // Recarregar a página com o dia feito não comemora de novo.
  const done = saved(page, 'item_completions')
  await today.click()
  await done
  await page.reload()
  await expect(today).toBeChecked()
  await expect(star(page)).toHaveCount(0)
})

test('as transições ficam entre 150 e 250 ms', async ({ page, signIn }) => {
  await signIn()
  await page.goto('/habitos')
  await page.getByRole('button', { name: 'Criar o primeiro hábito' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  const outside = await page.evaluate(() => {
    const ms = (list: string) =>
      list.split(',').map((t) => parseFloat(t) * (t.trim().endsWith('ms') ? 1 : 1000))
    const found: string[] = []
    let moving = 0
    for (const el of document.querySelectorAll('body *')) {
      const s = getComputedStyle(el)
      const times = [...ms(s.transitionDuration), ...ms(s.animationDuration)].filter((t) => t > 0)
      moving += times.length
      if (times.some((t) => t < 150 || t > 250)) found.push(`${el.tagName} ${times.join()}`)
    }
    return { found, moving }
  })
  expect(outside.moving).toBeGreaterThan(0)
  expect(outside.found).toEqual([])
})

test.describe('com movimento reduzido', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('marca na hora, sem estrela nem transição', async ({ page, signIn }) => {
    await signIn()
    const today = await habitToday(page)
    const stars = await countStars(page)
    const done = saved(page, 'item_completions')
    await today.click()
    await expect(today).toBeChecked()
    await done
    expect(await stars()).toBe(0)
    const slowest = await page.evaluate(() =>
      Math.max(
        ...[...document.querySelectorAll('body *')].flatMap((el) => {
          const s = getComputedStyle(el)
          return [...s.transitionDuration.split(','), ...s.animationDuration.split(',')].map(
            parseFloat,
          )
        }),
      ),
    )
    expect(slowest).toBeLessThan(0.001)
  })
})
