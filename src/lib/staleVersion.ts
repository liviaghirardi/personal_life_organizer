const KEY = 'lune:recarregou-em'
const WAIT_MS = 60_000

/**
 * Com o app aberto durante um deploy, os arquivos das telas ainda não visitadas
 * deixam de existir. Recarregar traz a versão nova. Só uma vez por minuto: se o
 * problema for outro (sem internet), quem explica é a tela de erro.
 */
export function reloadOnStaleVersion(reload = () => window.location.reload()) {
  window.addEventListener('vite:preloadError', (event) => {
    const last = Number(sessionStorage.getItem(KEY) ?? 0)
    if (!navigator.onLine || Date.now() - last < WAIT_MS) return
    sessionStorage.setItem(KEY, String(Date.now()))
    event.preventDefault()
    reload()
  })
}
