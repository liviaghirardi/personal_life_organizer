import { fillGoogle } from './dados.ts'
import { expect, test } from './fixtures.ts'

test('mostra os compromissos do Google e deixa escolher as agendas', async ({
  page,
  signIn,
  db,
}, info) => {
  await fillGoogle(db)
  await signIn()
  const today = page.getByRole('region', { name: 'Hoje', exact: true })
  await expect(today.getByRole('link', { name: /Almoço de família/ })).toBeVisible()
  await info.attach('hoje', { body: await page.screenshot(), contentType: 'image/png' })

  await page.goto('/agenda')
  await expect(page.getByRole('link', { name: /Almoço de família/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Confraternização/ })).toBeVisible()
  await info.attach('agenda', { body: await page.screenshot(), contentType: 'image/png' })

  await page.goto('/configuracoes')
  const card = page.getByRole('region', { name: 'Google Agenda' })
  const saved = page.waitForResponse((r) => r.url().includes('/rpc/google_show_calendar'))
  await card.getByRole('checkbox', { name: /Família/ }).uncheck()
  expect((await saved).ok()).toBe(true)
  await info.attach('configuracoes', { body: await card.screenshot(), contentType: 'image/png' })

  await page.goto('/agenda')
  await expect(page.getByRole('link', { name: /Confraternização/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Almoço de família/ })).toHaveCount(0)

  // Só consulta: pela API, a pessoa não altera as cópias.
  const { error } = await db.from('google_calendar_events').delete().eq('event_id', '3')
  expect(error?.code).toBe('42501')
})
