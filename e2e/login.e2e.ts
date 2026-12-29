import { expect, test } from './fixtures.ts'

test('entra com o Google e volta para a tela que tinha pedido', async ({ page }) => {
  await page.goto('/habitos')
  await expect(page).toHaveURL(/\/entrar\?voltar=%2Fhabitos$/)

  await page.getByRole('button', { name: 'Entrar com Google' }).click()
  const title = page.getByRole('heading', { name: 'Pequenos passos, todos os dias' })
  await expect(title).toBeVisible()
  await expect(page).toHaveURL(/\/habitos#?$/)

  // Continua dentro ao abrir de novo.
  await page.reload()
  await expect(title).toBeVisible()
})

test('conta o motivo quando o login falha e deixa tentar de novo', async ({ page }) => {
  // Só na primeira vez: o Supabase devolve o erro na busca e no # do endereço.
  await page.route(
    '**/auth/v1/authorize?**',
    (route) => {
      const back = new URL(new URL(route.request().url()).searchParams.get('redirect_to') ?? '')
      const problem = new URLSearchParams({
        error: 'server_error',
        error_code: 'unexpected_failure',
        error_description: 'Unable to exchange external code: 4/0Abc',
      })
      problem.forEach((value, key) => back.searchParams.set(key, value))
      back.hash = problem.toString()
      return route.fulfill({ status: 302, headers: { location: back.toString() } })
    },
    { times: 1 },
  )
  await page.goto('/habitos')
  const enter = page.getByRole('button', { name: 'Entrar com Google' })
  await enter.click()
  await expect(page.getByRole('alert')).toContainText('Motivo: Unable to exchange external code')

  await enter.click()
  await expect(page.getByRole('heading', { name: 'Pequenos passos, todos os dias' })).toBeVisible()
})
