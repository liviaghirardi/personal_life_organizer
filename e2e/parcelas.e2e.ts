import AxeBuilder from '@axe-core/playwright'
import { day } from './dados.ts'
import { expect, test } from './fixtures.ts'

/** Dia 1 do mês, tantos meses depois deste. */
function month(offset: number) {
  const [year, month1] = day(0).split('-').map(Number)
  return new Date(Date.UTC(year!, month1! - 1 + offset, 1)).toISOString().slice(0, 10)
}

for (const theme of ['claro', 'escuro'] as const) {
  test(`parcelas nas contas fixas, tema ${theme}`, async ({ page, signIn, db, session }, info) => {
    const card = await db.rpc('create_credit_card', {
      p_name: 'Roxo',
      p_closing_day: 31,
      p_due_day: 10,
      p_first_due: `${month(1).slice(0, 8)}10`,
    })
    expect(card.error).toBeNull()
    const buy = (description: string, first: number, installments: number) => ({
      card_id: card.data!.id,
      description,
      amount: 1200,
      installments,
      first_invoice: month(first),
    })
    const { error } = await db
      .from('card_purchases')
      .insert([buy('Notebook', -1, 12), buy('Curso de inglês para viagem', 1, 3)])
    expect(error).toBeNull()
    await db.from('profiles').update({ theme }).eq('id', session.user.id)
    await signIn()

    await page.goto('/financeiro/contas')
    await page.getByRole('button', { name: 'Conta fixa' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nova conta fixa' })
    await dialog.getByLabel('Nome').fill('Sofá')
    // Dia 1: o primeiro vencimento cai sempre no mês que vem, menos no próprio dia 1.
    await dialog.getByLabel('Vence todo dia').fill('1')
    await dialog.getByRole('checkbox', { name: /É parcelada/ }).check()
    await dialog.getByLabel('Valor da parcela (R$)').fill('150')
    await dialog.getByLabel('Total de parcelas').fill('10')
    await dialog.getByLabel(/^Número da parcela de/).fill('9')
    await expect(dialog).toContainText('Total do parcelamento: R$ 1.500,00.')
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await info.attach('formulario', { body: await page.screenshot(), contentType: 'image/png' })
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    await expect(page.getByText('Ela fica na agenda até a última parcela.')).toBeVisible()

    const fixed = page.getByRole('region', { name: 'Contas fixas' })
    await expect(fixed.getByRole('listitem', { name: 'Sofá' })).toContainText('Parcela 9 de 10')
    await expect(fixed).toContainText('R$ 150,00 por mês')
    const onCard = fixed.getByRole('list', { name: 'Parcelas no cartão' })
    await expect(onCard.getByRole('listitem', { name: 'Notebook' })).toContainText(
      'Parcela 2 de 12',
    )
    await expect(onCard.getByRole('listitem', { name: /^Curso/ })).toContainText('3 parcelas, de')

    // Duas ocorrências na agenda, e nada depois da última.
    const bill = await db
      .from('recurring_bills')
      .select('installments, last_installment, item:items(date, rrule)')
      .eq('name', 'Sofá')
      .single()
    const { date, rrule } = bill.data!.item as unknown as { date: string; rrule: string }
    const [y, m] = date.split('-').map(Number)
    const last = new Date(Date.UTC(y!, m!, 1)).toISOString().slice(0, 10)
    expect(bill.data).toMatchObject({ installments: 10, last_installment: last })
    expect(rrule).toBe(`FREQ=MONTHLY;BYMONTHDAY=1;UNTIL=${last.replaceAll('-', '')}`)

    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    const main = page.locator('main')
    expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    const size = page.viewportSize()!
    await page.setViewportSize({ width: size.width, height: 1500 })
    await info.attach('contas', { body: await page.screenshot(), contentType: 'image/png' })
    await page.setViewportSize(size)

    // Mudar o total empurra o fim.
    await fixed.getByRole('button', { name: 'Editar cadastro de Sofá' }).click()
    const edit = page.getByRole('dialog', { name: 'Editar conta fixa' })
    await expect(edit.getByLabel(/^Número da parcela de/)).toHaveValue('9')
    await edit.getByLabel('Total de parcelas').fill('12')
    await edit.getByRole('button', { name: 'Salvar' }).click()
    await expect(fixed.getByRole('listitem', { name: 'Sofá' })).toContainText('Parcela 9 de 12')

    // Cinco meses depois do primeiro vencimento, a conta acabou e saiu da lista.
    const after = new Date(Date.UTC(y!, m! - 1 + 5, 1)).toISOString().slice(0, 7)
    await page.goto(`/financeiro/contas?mes=${after}`)
    await expect(fixed.getByRole('listitem', { name: 'Notebook' })).toBeVisible()
    await expect(fixed.getByRole('listitem', { name: 'Sofá' })).toHaveCount(0)
    await expect(fixed.getByRole('listitem', { name: /^Curso/ })).toHaveCount(0)
  })
}
