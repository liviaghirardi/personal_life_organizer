import { type ReactNode, useDeferredValue } from 'react'

/**
 * Para o que fica abaixo da primeira parte de uma tela longa: o topo aparece
 * antes, e o resto é montado em seguida, em pedaços, sem travar o toque.
 */
export function RenderLater({ children }: { children: ReactNode }) {
  return useDeferredValue(true, false) ? children : null
}
