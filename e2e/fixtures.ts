import BaseAxeBuilder from '@axe-core/playwright'
import { randomUUID } from 'node:crypto'
import { test as base, expect, type Page } from '@playwright/test'
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../src/lib/database.types.ts'
import { localSupabase } from './supabase.ts'

const { url, publishableKey, secretKey } = localSupabase()
const auth = { persistSession: false, autoRefreshToken: false }

type Fixtures = {
  /** Sessão de uma conta nova, só deste teste. Ela fica no banco local, que é descartável. */
  session: Session
  /** O banco visto por essa conta, para preparar dados. */
  db: SupabaseClient<Database>
  /** Página com a tela do Google simulada (o resto do login é de verdade). */
  page: Page
  /** Entra pelo botão da tela de login e espera a Visão geral. */
  signIn: () => Promise<void>
}

export const test = base.extend<Fixtures>({
  // oxlint-disable-next-line no-empty-pattern
  session: async ({}, provide) => {
    const admin = createClient(url, secretKey, { auth })
    const email = `e2e-${randomUUID()}@example.com`
    const password = randomUUID()
    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'Luna Teste' },
    })
    if (created.error) throw created.error

    const client = createClient(url, publishableKey, { auth })
    const { data, error } = await client.auth.signInWithPassword({ email, password })
    if (error) throw error

    await provide(data.session)
  },

  db: async ({ session }, provide) => {
    const db = createClient<Database>(url, publishableKey, { auth })
    await db.auth.setSession(session)
    await provide(db)
  },

  page: async ({ page, session }, provide) => {
    // Rede de segurança: os testes nunca falam com o Supabase de produção.
    const production: string[] = []
    await page.route(/^https:\/\/[^/]+\.supabase\.co\//, (route) => {
      production.push(route.request().url())
      return route.abort()
    })
    // O Supabase mandaria para o Google e voltaria com a sessão no endereço.
    await page.route(`${url}/auth/v1/authorize?**`, (route) => {
      const params = new URL(route.request().url()).searchParams
      expect(params.get('provider')).toBe('google')
      const back = new URL(params.get('redirect_to') ?? '')
      back.hash = new URLSearchParams({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_in: String(session.expires_in),
        expires_at: String(session.expires_at),
        token_type: 'bearer',
      }).toString()
      return route.fulfill({ status: 302, headers: { location: back.toString() } })
    })
    await provide(page)
    expect(production).toEqual([])
  },

  signIn: async ({ page }, provide) => {
    await provide(async () => {
      await page.goto('/')
      await page.getByRole('button', { name: 'Entrar com Google' }).click()
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Luna')
    })
  },
})

export { expect }

/** Espera o banco confirmar a gravação: a tela muda antes, de forma otimista. */
export function saved(page: Page, table: string, method = 'POST') {
  return page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === `/rest/v1/${table}` &&
      r.request().method() === method &&
      r.ok(),
  )
}

/**
 * Espera as animações de entrada terminarem: no meio delas as cores ainda estão
 * misturadas com o fundo. As contínuas, como a do carregamento, não têm fim.
 */
const settle = (page: Page) =>
  // Olha o estado em vez de esperar "finished", que pode nunca responder se a
  // tela trocar o elemento no meio da animação.
  page.waitForFunction(
    () =>
      !document
        .getAnimations()
        .some(
          (a) =>
            a.playState === 'running' &&
            Number.isFinite(Number(a.effect?.getComputedTiming().endTime)),
        ),
  )

/** O axe, medindo a tela parada. */
export class AxeBuilder extends BaseAxeBuilder {
  readonly #page: Page
  constructor(options: { page: Page }) {
    super(options)
    this.#page = options.page
  }
  override async analyze() {
    await settle(this.#page)
    return super.analyze()
  }
}

/** Troca o tema da tela aberta, sem recarregar, e espera as cores assentarem. */
export async function showTheme(page: Page, theme: 'claro' | 'escuro') {
  await page.evaluate(async (name) => {
    if (name === 'escuro') document.documentElement.dataset.theme = name
    else delete document.documentElement.dataset.theme
    await new Promise(requestAnimationFrame)
  }, theme)
  await settle(page)
}
