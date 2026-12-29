import { mkdirSync } from 'node:fs'
import type { Locator, Page } from '@playwright/test'
import sharp from 'sharp'

const DIR = 'docs/imagens'

/** Fotografa a tela e grava em WebP, bem mais leve que PNG no repositório. */
export async function shoot(page: Page, name: string) {
  await settle(page)
  mkdirSync(DIR, { recursive: true })
  await sharp(await page.screenshot())
    .webp({ quality: 88 })
    .toFile(`${DIR}/${name}.webp`)
}

/** O logotipo da tela de login, com fundo transparente, para os temas do GitHub. */
export async function shootLogo(page: Page) {
  await settle(page)
  mkdirSync(DIR, { recursive: true })
  await page.evaluate(() => {
    const logo = document.querySelector('svg[aria-label="LUNÉ"]')?.parentElement
    if (!logo) throw new Error('Logotipo não encontrado.')
    logo.id = 'logo'
    logo.style.zoom = '1.6'
    document.body.replaceChildren(logo)
    document.documentElement.style.background = 'transparent'
    document.body.style.background = 'transparent'
  })
  for (const [name, color] of [
    ['logo', '#382c40'],
    ['logo-escuro', '#f1eaf4'],
  ]) {
    const logo = page.locator('#logo')
    await logo.evaluate((el, value) => (el.style.color = value), color)
    await logo.screenshot({ path: `${DIR}/${name}.png`, omitBackground: true })
  }
}

/** Espera os dados, as fontes e as transições da tela. */
export async function settle(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
}

/**
 * Monta um GIF quadro a quadro. O ponteiro é desenhado na página, porque o
 * navegador não o inclui nas fotos.
 */
export class Recorder {
  private readonly page: Page
  private readonly width: number
  private readonly frames: Buffer[] = []
  private readonly delays: number[] = []
  private x = 640
  private y = 420

  constructor(page: Page, width: number) {
    this.page = page
    this.width = width
  }

  async frame(ms: number) {
    await this.page.evaluate(
      ([x, y]) => {
        let el = document.getElementById('ponteiro')
        if (!el) {
          el = document.createElement('div')
          el.id = 'ponteiro'
          el.innerHTML =
            '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M5 2l14 11h-7l-4 7z" fill="#382c40" stroke="#fff" stroke-width="1.6"/></svg>'
          el.style.cssText = 'position:fixed;z-index:9999;pointer-events:none'
        }
        // Uma janela <dialog> aberta fica por cima de todo o resto da página.
        const top = document.querySelector('dialog[open]') ?? document.body
        if (el.parentElement !== top) top.append(el)
        el.style.left = `${x - 5}px`
        el.style.top = `${y - 2}px`
      },
      [this.x, this.y],
    )
    const shot = await this.page.screenshot()
    this.frames.push(await sharp(shot).resize({ width: this.width }).png().toBuffer())
    this.delays.push(ms)
  }

  async click(target: Locator) {
    await target.scrollIntoViewIfNeeded()
    const box = await target.boundingBox()
    if (!box) throw new Error('Nada para clicar.')
    const [fromX, fromY] = [this.x, this.y]
    const [toX, toY] = [box.x + box.width / 2, box.y + box.height / 2]
    for (const t of [0.35, 0.75, 1]) {
      this.x = fromX + (toX - fromX) * t
      this.y = fromY + (toY - fromY) * t
      await this.frame(t === 1 ? 260 : 60)
    }
    await target.click()
  }

  async type(target: Locator, value: string) {
    for (let i = 0; i < value.length; i += 3) {
      await target.pressSequentially(value.slice(i, i + 3))
      await this.frame(90)
    }
  }

  async save(name: string) {
    mkdirSync(DIR, { recursive: true })
    await sharp(this.frames, { join: { animated: true } })
      .gif({ delay: this.delays, loop: 0, colours: 128, interFrameMaxError: 6, effort: 8 })
      .toFile(`${DIR}/${name}.gif`)
  }
}
