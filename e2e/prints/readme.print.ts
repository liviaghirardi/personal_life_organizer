import { expect, saved, test } from '../fixtures.ts'
import { Recorder, settle, shoot, shootLogo } from './imagens.ts'
import { fillShowcase, freezeClock, TODAY } from './vitrine.ts'

test('logotipo', async ({ page }) => {
  await page.goto('/entrar')
  await shootLogo(page)
})

test('telas no computador', async ({ page, db, signIn }) => {
  const { database } = await fillShowcase(db)
  await freezeClock(page)
  await signIn()

  const screens = {
    'visao-geral': '/',
    agenda: '/agenda',
    caderno: `/estudos/disciplinas/${database}`,
    financeiro: '/financeiro',
    biblioteca: '/biblioteca',
    metas: '/metas',
    habitos: '/habitos',
  }
  for (const [name, path] of Object.entries(screens)) {
    await page.goto(path)
    await shoot(page, name)
  }

  await db.from('profiles').update({ theme: 'escuro' }).neq('theme', 'escuro')
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'escuro')
  await shoot(page, 'visao-geral-escuro')
})

test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true })

  test('telas no celular', async ({ page, db, signIn }) => {
    await fillShowcase(db)
    await freezeClock(page)
    await signIn()
    for (const [name, path] of [
      ['celular-visao-geral', '/'],
      ['celular-agenda', '/agenda'],
      ['celular-habitos', '/habitos'],
    ]) {
      await page.goto(path)
      await shoot(page, name)
    }
  })
})

test.describe('GIF', () => {
  test.use({ viewport: { width: 1200, height: 750 }, deviceScaleFactor: 1 })

  test('captura, organiza e conclui', async ({ page, db, signIn }) => {
    test.setTimeout(90_000)
    await fillShowcase(db)
    await freezeClock(page)
    await signIn()
    await settle(page)
    const gif = new Recorder(page, 900)
    const sidebar = page.getByRole('navigation').first()

    // 1. Anotar rapidinho
    await gif.frame(1200)
    await gif.click(page.getByRole('button', { name: 'Anotar rapidinho' }))
    const capture = page.getByRole('dialog', { name: 'Anotar rapidinho' })
    await gif.type(capture.getByLabel('O que você quer lembrar?'), 'Comprar o presente da Bia')
    const captured = saved(page, 'inbox')
    await gif.click(capture.getByRole('button', { name: 'Salvar' }))
    await captured
    await page.waitForTimeout(300)
    await gif.frame(1200)

    await expect(page.getByText('Anotado na caixa de entrada.')).toBeHidden()

    // 2. Organizar a captura
    await gif.click(sidebar.getByRole('link', { name: /^Caixa de entrada/ }))
    await settle(page)
    await gif.frame(900)
    const card = page.getByRole('listitem').filter({ hasText: 'Comprar o presente da Bia' })
    await gif.click(card.getByRole('button', { name: 'Organizar' }))
    const form = page.getByRole('form', { name: 'Organizar captura' })
    await gif.frame(700)
    await form.getByLabel('Dia').fill(TODAY)
    await gif.frame(900)
    await gif.click(form.getByRole('button', { name: 'Transformar em tarefa' }))
    await settle(page)
    await gif.frame(1000)
    await expect(page.getByText('Virou tarefa.')).toBeHidden()

    // 3. Concluir na Visão geral
    await gif.click(sidebar.getByRole('link', { name: 'Visão geral' }))
    await settle(page)
    await gif.frame(1000)
    await gif.click(page.getByRole('checkbox', { name: 'Comprar o presente da Bia: feito' }))
    await page.waitForTimeout(300)
    await gif.frame(1200)

    // 4. Outros módulos
    for (const name of ['Agenda e rotina', 'Metas e objetivos', 'Biblioteca']) {
      await gif.click(sidebar.getByRole('link', { name }))
      await settle(page)
      await gif.frame(1600)
    }
    await gif.save('lune')
  })
})
