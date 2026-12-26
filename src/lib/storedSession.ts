import type { Session } from '@supabase/supabase-js'

/** Onde o cliente do Supabase guarda a sessão neste aparelho. */
export const SESSION_KEY = `sb-${hostOf(import.meta.env.VITE_SUPABASE_URL)}-auth-token`

function hostOf(url: string | undefined): string {
  try {
    return new URL(url ?? '').hostname.split('.')[0]
  } catch {
    return 'local'
  }
}

/**
 * A sessão guardada no aparelho, mesmo com o acesso vencido. Sem internet não
 * dá para renovar o acesso, mas a pessoa continua sendo a mesma: serve para
 * abrir o app com os dados salvos. O Supabase apaga a sessão quando ela deixa
 * de valer de verdade.
 */
export function readStoredSession(): Session | null {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as Session | null
    return session?.user?.id && session.refresh_token ? session : null
  } catch {
    return null
  }
}
