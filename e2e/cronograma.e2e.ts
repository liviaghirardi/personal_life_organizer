import { readFile } from 'node:fs/promises'
import { fillEverything } from './dados.ts'
import { expect, test } from './fixtures.ts'

test('baixa o cronograma do concurso em planilha', async ({ page, signIn, db }, info) => {
  const screens = await fillEverything(db)
  await signIn()
  await page.goto(screens.find((s) => s.startsWith('/estudos/concursos/'))!)
  const section = page.getByRole('region', { name: 'Cronograma' })
  const waiting = page.waitForEvent('download')
  await section.getByRole('button', { name: 'Exportar cronograma' }).click()
  const download = await waiting
  expect(download.suggestedFilename()).toMatch(
    /^cronograma-tribunal-regional-do-trabalho-da-2a?-regiao-\d{4}-\d\d-\d\d\.csv$/,
  )
  const lines = (await readFile(await download.path(), 'utf8')).trim().split('\r\n')
  expect(lines[0]).toContain('Data;Dia da semana;Matéria;Tópico;Tipo')
  expect(lines[1]).toMatch(/^\d\d\/\d\d\/\d{4};[^;]+;Português;Crase;Estudo;\d+;Feito$/)
  expect(lines.at(-1)).toMatch(/^;;Português;Concordância verbal e nominal;.*;Sem dia marcado$/)
  await expect(page.getByText(/Cronograma exportado/)).toBeVisible()
  await info.attach('cronograma', { body: await section.screenshot(), contentType: 'image/png' })
})
