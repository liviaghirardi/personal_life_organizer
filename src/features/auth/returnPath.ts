/** O que uma volta do login que falhou deixa no endereço. */
const SIGN_IN_ERROR_PARAMS = ['error', 'error_code', 'error_description']

/**
 * Só aceita caminhos internos do app, para o login não redirecionar para fora.
 * Tira o erro de uma tentativa anterior: se ele voltasse no endereço, o
 * Supabase recusaria também o login seguinte, mesmo dando certo.
 */
export function safeReturnPath(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/'
  const [path, search] = value.split('?', 2)
  if (!search) return value
  const params = new URLSearchParams(search)
  if (!SIGN_IN_ERROR_PARAMS.some((name) => params.has(name))) return value
  for (const name of SIGN_IN_ERROR_PARAMS) params.delete(name)
  return params.size > 0 ? `${path}?${params}` : path
}
