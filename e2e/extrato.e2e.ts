import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'

/** PDF mínimo, só com textos em posições, no formato do extrato do Mercado Pago. */
function makePdf(texts: [x: number, y: number, text: string][]): Buffer {
  const escape = (s: string) => s.replace(/[\\()]/g, '\\$&')
  const content = texts
    .map(([x, y, s]) => `BT /F1 8 Tf 1 0 0 1 ${x} ${y} Tm (${escape(s)}) Tj ET`)
    .join('\n')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 5 0 R /Resources << /Font << /F1 4 0 R >> >> >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = objects.map((body, i) => {
    const at = pdf.length
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`
    return at
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return Buffer.from(pdf, 'latin1')
}

const line = (
  y: number,
  date: string,
  id: string,
  description: string[],
  value: string,
  balance: string,
): [number, number, string][] => [
  [41, y, date],
  ...description.map((text, i): [number, number, string] => [
    89,
    y + (description.length - 1) * 6 - i * 12,
    text,
  ]),
  [197, y, id],
  [300, y, value],
  [376, y, balance],
]

const STATEMENT = makePdf([
  [41, 780, 'EXTRATO DE CONTA'],
  [41, 765, 'Luna Teste da Silva'],
  [41, 740, 'Saldo inicial:'],
  [120, 740, 'R$ 1.000,00'],
  [300, 740, 'Saldo final:'],
  [380, 740, 'R$ 580,00'],
  [41, 700, 'Data'],
  [89, 700, 'Descrição'],
  [197, 700, 'ID da operação'],
  [312, 700, 'Valor'],
  [384, 700, 'Saldo'],
  ...line(
    660,
    '05-01-2027',
    '100000000001',
    ['Pagamento', 'Padaria Lua'],
    'R$ -20,00',
    'R$ 980,00',
  ),
  ...line(
    625,
    '06-01-2027',
    '100000000002',
    ['Dinheiro reservado', 'Viagem'],
    'R$ -50,00',
    'R$ 930,00',
  ),
  ...line(
    590,
    '07-01-2027',
    '100000000003',
    ['Pagamento de fatura', 'Cartão de crédito'],
    'R$ -300,00',
    'R$ 630,00',
  ),
  ...line(
    555,
    '08-01-2027',
    '100000000004',
    ['Pix enviado Luna Teste da', 'Silva'],
    'R$ -50,00',
    'R$ 580,00',
  ),
])

const NUBANK = `Data,Valor,Identificador,Descrição
08/01/2027,50.00,aaa-1,Transferência recebida pelo Pix - LUNA TESTE DA SILVA - MERCADO PAGO IP LTDA
09/01/2027,-15.00,aaa-2,Compra no débito - Livraria Mar`

async function choose(page: Page, name: string, mimeType: string, buffer: Buffer) {
  await page.goto('/financeiro?mes=2027-01')
  await page.getByRole('button', { name: 'Importar extrato' }).click()
  const dialog = page.getByRole('dialog', { name: 'Importar extrato' })
  await dialog.getByLabel('Escolher arquivo CSV ou PDF').setInputFiles({ name, mimeType, buffer })
  return dialog
}

test('importa os extratos de dois bancos sem contar nada duas vezes', async ({
  page,
  signIn,
  db,
}, info) => {
  const accounts = await db
    .from('bank_accounts')
    .insert([
      { name: 'Mercado Pago', starting_amount: 1000, starting_on: '2027-01-01', is_default: true },
      { name: 'Nubank', starting_amount: 0, starting_on: '2027-01-01', is_default: false },
    ])
    .select()
  expect(accounts.error).toBeNull()
  // Criado agora, com o saldo de hoje: os movimentos depois disso somam.
  expect(
    (
      await db
        .from('savings_pots')
        .insert({ name: 'Viagem', starting_amount: 200, created_at: '2027-01-02T12:00:00Z' })
    ).error,
  ).toBeNull()
  expect(
    (
      await db.rpc('create_credit_card', {
        p_name: 'Cartão azul',
        p_closing_day: 9,
        p_due_day: 18,
        p_first_due: '2027-01-18',
      })
    ).error,
  ).toBeNull()
  // Registrado antes como gasto comum: vai ser corrigido.
  expect(
    (
      await db.from('transactions').insert({
        kind: 'saida',
        amount: 300,
        description: 'Pagamento de fatura Cartão de crédito',
        occurred_on: '2027-01-07',
      })
    ).error,
  ).toBeNull()
  await signIn()

  const files: string[] = []
  page.on('request', (r) => files.push(`${r.method()} ${r.url()}`))
  await page.goto('/financeiro')
  await page.waitForLoadState('networkidle')
  expect(files.some((f) => /leitor-pdf|pdf\.worker/.test(f))).toBe(false)

  let dialog = await choose(page, 'extrato.pdf', 'application/pdf', STATEMENT)
  await expect(
    dialog.getByText(/2 novos · 0 já registrados · 0 com problema · 1 para corrigir · 1 esperando/),
  ).toBeVisible()
  await expect(dialog.getByLabel('Conta deste extrato')).toHaveValue(
    accounts.data!.find((a) => a.name === 'Mercado Pago')!.id,
  )
  await expect(dialog.getByLabel('Seu nome no extrato')).toHaveValue('Luna Teste da Silva')
  await expect(dialog.getByText('Viagem: de R$ 200,00 para R$ 250,00')).toBeVisible()
  await dialog
    .getByLabel('Outra conta de Pix enviado Luna Teste da Silva, 08/01')
    .selectOption('Nubank')

  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await info.attach(`previa-${colorScheme}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    })
  }
  // Nada passa da borda, nem na janela nem na lista, que rola sozinha.
  for (const area of [dialog, dialog.getByRole('list').first()])
    expect(await area.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(false)
  await dialog.getByRole('list').first().scrollIntoViewIfNeeded()
  await info.attach('lista', { body: await page.screenshot(), contentType: 'image/png' })
  await dialog.getByRole('button', { name: 'Importar 4 lançamentos' }).click()
  await expect(page.getByText('4 lançamentos importados.')).toBeVisible()

  // O outro lado da transferência já está registrado.
  dialog = await choose(page, 'NU_1.csv', 'text/csv', Buffer.from(NUBANK))
  await expect(dialog.getByText(/1 novo · 1 já registrado · 0 com problema/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Importar 1 lançamento' }).click()
  await expect(page.getByText('1 lançamento importado.')).toBeVisible()

  // De novo o mesmo PDF: nada novo.
  dialog = await choose(page, 'extrato.pdf', 'application/pdf', STATEMENT)
  await expect(dialog.getByText(/0 novos · 4 já registrados · 0 com problema/)).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Importar 0 lançamentos' })).toBeDisabled()

  const { data } = await db.from('transactions').select('*').order('occurred_on')
  expect(data!.map((t) => [t.amount, t.is_reserve, t.bill_due_on, t.external_id])).toEqual([
    [20, false, null, '100000000001'],
    [50, true, null, '100000000002'],
    [300, false, '2027-01-18', '100000000003'],
    [15, false, null, 'aaa-2'],
  ])
  const balances = await db.rpc('account_balances', { p_until: '2027-01-31' })
  expect(balances.data!.map((b) => b.balance).sort((a, b) => a - b)).toEqual([35, 580])

  // O arquivo não saiu do aparelho.
  const sent = files.filter((f) => !f.startsWith('GET') && !/\/rest\/v1\/|\/auth\/v1\//.test(f))
  expect(sent).toEqual([])
})
