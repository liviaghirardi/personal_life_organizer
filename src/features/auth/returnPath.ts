/** Só aceita caminhos internos do app, para o login não redirecionar para fora. */
export function safeReturnPath(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/'
}
