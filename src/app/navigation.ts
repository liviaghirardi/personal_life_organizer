import { type RefObject, useEffect, useRef } from 'react'
import { useLocation, useMatches } from 'react-router'

/** Nome da tela, declarado em cada rota (`handle`) em routes.tsx. */
export type RouteHandle = { title: string }

/** Põe o nome da tela no título da aba, que o leitor de tela lê primeiro. */
export function usePageTitle(): string | undefined {
  const matches = useMatches()
  const title = matches
    .map((m) => (m.handle as RouteHandle | undefined)?.title)
    .findLast((t) => t !== undefined)
  useEffect(() => {
    document.title = title ? `${title} · LUNÉ` : 'LUNÉ'
  }, [title])
  return title
}

/**
 * Ao trocar de tela, leva o foco para o conteúdo novo: o Tab continua dali e o
 * leitor de tela anuncia onde a pessoa está. Não tira o foco de um campo ou de
 * uma janela que a própria tela já tenha focado.
 */
export function useFocusOnNavigation(mainRef: RefObject<HTMLElement | null>) {
  const { pathname } = useLocation()
  const previous = useRef(pathname)
  useEffect(() => {
    if (previous.current === pathname) return
    previous.current = pathname
    const main = mainRef.current
    const active = document.activeElement
    if (!main || main.contains(active) || active?.closest('[role="dialog"]')) return
    main.focus({ preventScroll: true })
  }, [pathname, mainRef])
}
