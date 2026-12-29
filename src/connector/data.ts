import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../lib/database.types.ts'

export type ConnectorDb = SupabaseClient<Database>

const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }

export type ConnectorConfig = { url: string; publishableKey: string }

/** As mesmas variáveis do app: a chave é a publicável, nunca a de serviço. */
export function connectorConfig(): ConnectorConfig {
  const url = process.env.VITE_SUPABASE_URL
  const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !publishableKey) {
    throw new Error('Faltam VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY.')
  }
  return { url, publishableKey }
}

/** O banco visto pela pessoa que conectou: quem decide o acesso é o RLS. */
export function connectorDb({ url, publishableKey }: ConnectorConfig, token: string): ConnectorDb {
  return createClient<Database>(url, publishableKey, {
    auth,
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
}

/**
 * Confere o token com o Supabase, e não só a assinatura: assim, desconectar
 * vale na hora. Só aceita tokens de conector; o do próprio app não serve.
 */
export async function verifyConnectorToken(
  { url, publishableKey }: ConnectorConfig,
  token: string,
): Promise<{ clientId: string; expiresAt?: number } | null> {
  const { data, error } = await createClient(url, publishableKey, { auth }).auth.getUser(token)
  if (error || !data.user) return null
  const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as {
    client_id?: string
    exp?: number
  }
  return payload.client_id ? { clientId: payload.client_id, expiresAt: payload.exp } : null
}
