import { createHash, randomBytes } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { handleMcp } from '../src/connector/server.ts'
import { fillEverything } from './dados.ts'
import { expect, test } from './fixtures.ts'
import { localSupabase } from './supabase.ts'

const { url, publishableKey, secretKey } = localSupabase()
process.env.VITE_SUPABASE_URL = url
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = publishableKey

const BACK = 'https://claude.ai/api/mcp/auth_callback'
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })

/** Faz o papel do Claude: pede o acesso e abre a pergunta no LUNÉ. */
async function askForAccess(page: Page) {
  const admin = createClient(url, secretKey, { auth: { persistSession: false } })
  const created = await admin.auth.admin.oauth.createClient({
    client_name: 'Claude',
    redirect_uris: [BACK],
    token_endpoint_auth_method: 'none',
  })
  if (created.error) throw created.error
  const clientId = created.data.client_id

  const verifier = randomBytes(32).toString('base64url')
  const authorize = new URL(`${url}/auth/v1/oauth/authorize`)
  authorize.search = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: BACK,
    state: 'estado',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString()
  const asked = await fetch(authorize, { redirect: 'manual' })
  // O endereço do app, no Supabase local, é o do servidor de desenvolvimento.
  const consent = new URL(asked.headers.get('location') ?? '')
  expect(consent.pathname).toBe('/oauth/consent')

  await page.route(`${BACK}**`, (route) => route.fulfill({ body: 'De volta ao Claude' }))
  await page.goto(consent.pathname + consent.search)

  return async () => {
    await page.waitForURL(`${BACK}**`)
    const back = new URL(page.url()).searchParams
    expect(back.get('state')).toBe('estado')
    const response = await fetch(`${url}/auth/v1/oauth/token`, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: back.get('code') ?? '',
        redirect_uri: BACK,
        client_id: clientId,
        code_verifier: verifier,
      }),
    })
    const token = (await response.json()) as { access_token: string }
    expect(response.ok, JSON.stringify(token)).toBe(true)
    return token.access_token
  }
}

function send(token: string | null, method: string, params: object = {}) {
  return handleMcp(
    new Request('http://localhost/api/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
  )
}

async function rpc(token: string, method: string, params: object = {}) {
  const response = await send(token, method, params)
  const body = await response.text()
  expect(response.status, body).toBe(200)
  const json = body.startsWith('{') ? body : (/^data: (.+)$/m.exec(body)?.[1] ?? '')
  return JSON.parse(json).result
}

async function call(token: string, name: string, args: object = {}) {
  const result = await rpc(token, 'tools/call', { name, arguments: args })
  const text = result.content[0].text as string
  return result.isError ? { erro: text } : JSON.parse(text)
}

test('conecta o Claude, usa as ferramentas e desconecta', async ({ page, db, session }) => {
  test.setTimeout(90_000)
  await fillEverything(db)

  // Sem token, ou com o token do próprio app, o servidor não responde.
  const refused = await send(null, 'tools/list')
  expect(refused.status).toBe(401)
  expect(refused.headers.get('www-authenticate')).toContain(
    '/.well-known/oauth-protected-resource/api/mcp',
  )
  expect((await send(session.access_token, 'tools/list')).status).toBe(401)

  // O pedido passa pelo login e volta para a pergunta.
  const finish = await askForAccess(page)
  await page.getByRole('button', { name: 'Entrar com Google' }).click()
  await expect(
    page.getByRole('heading', { name: 'Permitir que Claude use seu LUNÉ?' }),
  ).toBeVisible()
  await expect(page.getByText('claude.ai')).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  const extra = await page.evaluate(() => document.body.scrollWidth - innerWidth)
  expect(extra).toBeLessThanOrEqual(0)
  await page.getByRole('button', { name: 'Permitir' }).click()
  const token = await finish()

  const { tools } = await rpc(token, 'tools/list')
  expect(tools.map((t: { name: string }) => t.name).sort()).toEqual([
    'anotar',
    'concluir',
    'criar_item',
    'editar_item',
    'listar_agenda',
    'listar_concursos',
    'listar_pendencias',
    'reajustar_cronograma',
  ])

  // Agenda: criar, editar, concluir e ver.
  const hoje = today()
  const { criado } = await call(token, 'criar_item', {
    titulo: 'Pagar o boleto da faculdade',
    data: hoje,
    inicio: '10:00',
  })
  await call(token, 'editar_item', { id: criado.id, inicio: '11:30' })
  expect(await call(token, 'concluir', { id: criado.id })).toMatchObject({ feito: true })
  const agenda = await call(token, 'listar_agenda')
  expect(agenda.hoje).toBe(hoje)
  expect(agenda.itens).toContainEqual(
    expect.objectContaining({ id: criado.id, inicio: '11:30', data: hoje, feito: true }),
  )
  await call(token, 'concluir', { id: criado.id, feito: false })
  const again = await call(token, 'listar_agenda')
  expect(again.itens.find((i: { id: string }) => i.id === criado.id).feito).toBe(false)

  // Caixa de entrada e o que ficou para trás.
  await call(token, 'anotar', { texto: 'Ideia do Claude' })
  const pending = await call(token, 'listar_pendencias')
  expect(pending.caixa_de_entrada.map((e: { texto: string }) => e.texto)).toContain(
    'Ideia do Claude',
  )
  expect(pending.ficaram_para_tras.map((i: { titulo: string }) => i.titulo)).toContain(
    'Tarefa que ficou para trás',
  )

  // Valores que o LUNÉ não aceita viram uma explicação.
  expect((await call(token, 'criar_item', { titulo: 'x', inicio: '10:00' })).erro).toContain('data')

  // Cronograma: prévia, código errado, código certo.
  const { concursos } = await call(token, 'listar_concursos')
  const ask = { concurso_id: concursos[0].id, modo: 'redistribuir' }
  const topics = () =>
    db.from('contest_topics').select('study_item_id').not('study_item_id', 'is', null)
  const preview = await call(token, 'reajustar_cronograma', ask)
  expect(preview.aplicado).toBe(false)
  expect(preview.mudancas.length).toBeGreaterThan(0)
  expect((await topics()).data).toEqual([])
  const wrong = await call(token, 'reajustar_cronograma', { ...ask, codigo: 'inventado' })
  expect(wrong.aplicado).toBe(false)
  expect((await topics()).data).toEqual([])
  const applied = await call(token, 'reajustar_cronograma', { ...ask, codigo: preview.codigo })
  expect(applied.aplicado).toBe(true)
  expect((await topics()).data?.length).toBe(preview.mudancas.length)

  // Direto na API, o token do conector continua sem ver o resto.
  const direct = createClient(url, publishableKey, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  for (const table of ['transactions', 'recurring_bills', 'doctors', 'journal_entries', 'profiles'])
    expect((await direct.from(table).select('*')).data, table).toEqual([])
  const bill = await db.from('recurring_bills').select('item_id').limit(1).single()
  const embedded = await direct
    .from('items')
    .select('id, recurring_bills(amount)')
    .eq('id', bill.data!.item_id!)
  expect(embedded.data?.[0]?.recurring_bills ?? []).toEqual([])
  const saved = await direct.rpc('google_calendar_status')
  expect(saved.error?.code).toBe('42501')
  expect((await db.rpc('google_calendar_status')).error).toBeNull()
  expect(
    (await call(token, 'editar_item', { id: bill.data!.item_id, titulo: 'x' })).erro,
  ).toContain('Financeiro')

  // Desconectar vale na hora.
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.goto('/configuracoes')
  await page.getByRole('button', { name: 'Desconectar Claude' }).click()
  await expect(page.getByText('Claude não tem mais acesso.')).toBeVisible()
  expect((await send(token, 'tools/list')).status).toBe(401)
})

test('uma pessoa não alcança os dados de outra', async ({ page, db }) => {
  // Outra conta, com um item que esta não pode ver nem mudar.
  const admin = createClient(url, secretKey, { auth: { persistSession: false } })
  const other = await admin.auth.admin.createUser({
    email: `e2e-${randomBytes(8).toString('hex')}@example.com`,
    email_confirm: true,
  })
  const item = await admin
    .from('items')
    .insert({ user_id: other.data.user!.id, title: 'Da outra pessoa', date: today() })
    .select()
    .single()
  if (item.error) throw item.error
  await db.from('items').insert({ title: 'Meu', date: today() })

  const finish = await askForAccess(page)
  await page.getByRole('button', { name: 'Entrar com Google' }).click()
  await page.getByRole('button', { name: 'Permitir' }).click()
  const token = await finish()

  const { itens } = await call(token, 'listar_agenda')
  expect(itens.map((i: { titulo: string }) => i.titulo)).toEqual(['Meu'])
  const id = item.data.id
  expect((await call(token, 'editar_item', { id, titulo: 'x' })).erro).toContain('Não encontrei')
  expect((await call(token, 'concluir', { id })).erro).toContain('Não encontrei')
})
