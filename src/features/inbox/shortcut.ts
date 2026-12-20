/** Atalho para abrir: tecla N (fora de campos de texto) ou Ctrl/⌘ + K. */
export function isCaptureShortcut(e: globalThis.KeyboardEvent): boolean {
  if (e.altKey) return false
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') return true
  if (e.ctrlKey || e.metaKey || e.key.toLowerCase() !== 'n') return false
  const el = e.target as HTMLElement | null
  const typing =
    el?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el?.tagName ?? '')
  return !typing
}
