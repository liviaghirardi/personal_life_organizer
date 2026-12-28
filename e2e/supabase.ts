import { execSync } from 'node:child_process'

export type LocalSupabase = { url: string; publishableKey: string; secretKey: string }

/**
 * Endereço e chaves do Supabase local (`npm run e2e:db`). O CLI só informa os
 * do banco local; a checagem do endereço garante que nada rode na produção.
 */
export function localSupabase(): LocalSupabase {
  // Os workers do Playwright recebem o valor pronto do processo principal.
  const saved = process.env.LUNE_E2E_SUPABASE
  if (saved) return JSON.parse(saved) as LocalSupabase

  let status: Record<string, string>
  try {
    const out = execSync('npx supabase status -o json', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    status = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1))
  } catch {
    throw new Error('O Supabase local não está rodando. Abra o Docker e rode `npm run e2e:db`.')
  }

  const local = {
    url: status.API_URL,
    publishableKey: status.PUBLISHABLE_KEY,
    secretKey: status.SECRET_KEY,
  }
  if (!local.url || !['127.0.0.1', 'localhost'].includes(new URL(local.url).hostname)) {
    throw new Error(`Os testes só rodam no Supabase local, não em ${local.url}.`)
  }
  if (!local.publishableKey || !local.secretKey) {
    throw new Error('O Supabase local não informou as chaves da API.')
  }
  process.env.LUNE_E2E_SUPABASE = JSON.stringify(local)
  return local
}
