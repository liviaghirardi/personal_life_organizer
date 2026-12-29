/** Causas que o Supabase só conta na descrição; o resto dela vem do endereço e não vai para a tela. */
const KNOWN_CAUSES = [
  'Unable to exchange external code',
  'Error getting user profile from external provider',
  'Error getting user email from external provider',
  'Database error saving new user',
]

/**
 * Motivo curto de um login que voltou do Google sem dar certo, para mostrar na
 * tela: no celular não dá para abrir o console e descobrir.
 */
export function signInProblem(error: unknown): string {
  const { name, message, code, details } = (error ?? {}) as {
    name?: string
    message?: string
    code?: string
    details?: { error?: string; code?: string } | null
  }
  const known = KNOWN_CAUSES.find((cause) => message?.startsWith(cause))
  if (known) return known
  const reason = [details?.code, details?.error, code, name].find(
    (value) => value && !value.startsWith('unspecified_') && /^\w{1,60}$/.test(value),
  )
  return reason ?? 'desconhecido'
}
