import { readFile } from 'node:fs/promises'
import { day, fillEverything } from './dados.ts'
import { AxeBuilder, expect, test } from './fixtures.ts'

test('baixa o cronograma do concurso em planilha', async ({ page, signIn, db }, info) => {
  const screens = await fillEverything(db)
  await signIn()
  await page.goto(screens.find((s) => s.startsWith('/estudos/concursos/'))!)
  const section = page.getByRole('region', { name: 'Cronograma' })
  const waiting = page.waitForEvent('download')
  await section.getByRole('button', { name: 'Exportar cronograma' }).click()
  // Antes de ler o arquivo: o aviso some em 3 segundos.
  await expect(page.getByText(/Cronograma exportado/)).toBeVisible()
  const download = await waiting
  expect(download.suggestedFilename()).toMatch(
    /^cronograma-tribunal-regional-do-trabalho-da-2a?-regiao-\d{4}-\d\d-\d\d\.csv$/,
  )
  const lines = (await readFile(await download.path(), 'utf8')).trim().split('\r\n')
  expect(lines[0]).toContain('Data;Dia da semana;Matéria;Tópico;Tipo')
  expect(lines[1]).toMatch(/^\d\d\/\d\d\/\d{4};[^;]+;Português;Crase;Estudo;\d+;Feito$/)
  expect(lines.at(-1)).toMatch(/^;;Português;Concordância verbal e nominal;.*;Sem dia marcado$/)
  await info.attach('cronograma', { body: await section.screenshot(), contentType: 'image/png' })
})

for (const theme of ['claro', 'escuro'] as const) {
  test(`página do cronograma: marcar, mudar o dia e estudar, tema ${theme}`, async ({
    page,
    signIn,
    db,
    session,
  }, info) => {
    const add = async (
      table: 'contests' | 'contest_subjects' | 'contest_topics',
      rows: object[],
    ) => {
      const { data, error } = await db
        .from(table)
        .insert(rows as never)
        .select('id')
      if (error) throw error
      return data.map((r) => r.id)
    }
    const today = day(0)
    const [contest] = await add('contests', [
      { name: 'Prefeitura de Exemplo', exam_date: '2030-05-20' },
    ])
    const [port, info_] = await add('contest_subjects', [
      { contest_id: contest, name: 'Língua Portuguesa', position: 0 },
      { contest_id: contest, name: 'Noções de Informática', position: 1 },
    ])
    const topics = await add('contest_topics', [
      { subject_id: port, title: 'Interpretação de textos', position: 0 },
      { subject_id: port, title: 'Concordância verbal e nominal', position: 1 },
      { subject_id: info_, title: 'Segurança da informação e cópias de segurança', position: 0 },
      { subject_id: info_, title: 'Planilhas eletrônicas', position: 1 },
    ])
    for (const id of topics.slice(0, 3)) {
      const { error } = await db.rpc('plan_topic', { p_topic_id: id, p_date: today })
      expect(error).toBeNull()
    }
    await db.from('profiles').update({ theme }).eq('id', session.user.id)
    await signIn()

    await page.goto('/estudos?aba=concursos')
    await page.getByRole('link', { name: 'Cronograma' }).click()
    const todayBox = page.getByRole('region', { name: /hoje$/ })
    await expect(todayBox.getByRole('checkbox')).toHaveCount(3)

    await todayBox.getByRole('checkbox', { name: /^Interpretação/ }).check()
    await expect(page.getByRole('progressbar')).toHaveAccessibleName(/^1 de \d feitos/)

    await page.getByText('Sem dia marcado (1)').click()
    await page.getByRole('button', { name: 'Marcar um dia: Planilhas eletrônicas, Estudo' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click()
    await expect(todayBox.getByRole('checkbox')).toHaveCount(4)
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await page.waitForLoadState('networkidle')
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    const main = page.locator('main')
    expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    const size = page.viewportSize()!
    await page.setViewportSize({ width: size.width, height: 1700 })
    await info.attach('pagina', { body: await page.screenshot(), contentType: 'image/png' })
    await page.setViewportSize(size)

    await todayBox.getByRole('button', { name: /^Mudar o dia: Planilhas/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Tirar do cronograma' }).click()
    await expect(todayBox.getByRole('checkbox')).toHaveCount(3)
  })
}
