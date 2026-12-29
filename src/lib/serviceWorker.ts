import { registerSW } from 'virtual:pwa-register'

const FIRST_VISIT_DELAY_MS = 3000

/**
 * Instala o service worker, que guarda todas as telas no aparelho. Na primeira
 * visita espera a tela abrir, para não disputar a internet com ela. Nas outras
 * começa na hora: uma versão nova recarrega o app, e é melhor que seja logo.
 */
export function startServiceWorker() {
  if (!('serviceWorker' in navigator)) return
  const start = () => void registerSW({ immediate: true })
  if (navigator.serviceWorker.controller) start()
  else window.addEventListener('load', () => setTimeout(start, FIRST_VISIT_DELAY_MS))
}
