import { expect, test } from './fixtures.ts'

test('baixa o código de cada tela só quando ela é aberta', async ({ page, signIn }) => {
  const files: string[] = []
  page.on('request', (r) => files.push(new URL(r.url()).pathname))
  const asked = (name: string) => files.some((f) => f.startsWith(`/assets/${name}-`))

  await signIn()
  await page.waitForLoadState('networkidle')
  expect(asked('AgendaPage')).toBe(false)
  expect(asked('StudiesPage')).toBe(false)

  await page
    .getByRole('navigation')
    .getByRole('link', { name: /Agenda/ })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: / a \d+ de / })).toBeVisible()
  expect(asked('AgendaPage')).toBe(true)
  expect(asked('StudiesPage')).toBe(false)
})

test('avisa quando o código da tela não chega', async ({ page, signIn }) => {
  await signIn()
  await page.route('**/assets/AgendaPage-*', (route) => route.abort())
  await page.goto('/agenda')
  await expect(page.getByRole('heading', { name: 'Não deu para abrir esta tela' })).toBeVisible()

  await page.unroute('**/assets/AgendaPage-*')
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(page.getByRole('heading', { level: 1, name: / a \d+ de / })).toBeVisible()
})

test.describe('com o app guardado no aparelho', () => {
  test.use({ serviceWorkers: 'allow' })

  test('abre sem internet uma tela nunca visitada', async ({ page, context, signIn }) => {
    await signIn()
    await page.evaluate(() => navigator.serviceWorker.ready)
    // Controlada pelo service worker, a página já não depende da rede.
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Luna')

    await context.setOffline(true)
    await page.goto('/biblioteca')
    await expect(page.getByRole('heading', { level: 1, name: 'Suas leituras' })).toBeVisible()
    await context.setOffline(false)
  })
})
