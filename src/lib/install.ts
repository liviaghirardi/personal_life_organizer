import { useSyncExternalStore } from 'react'

/** Convite de instalação do Chrome e do Edge (ainda fora dos tipos do DOM). */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallState =
  /** Já está aberto como app. */
  | 'installed'
  /** O navegador deixa instalar por um botão. */
  | 'ready'
  /** iPhone e iPad: só pelo menu Compartilhar. */
  | 'ios'
  /** Outros navegadores: pelo menu, quando existe. */
  | 'manual'

let promptEvent: InstallPromptEvent | null = null
let justInstalled = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

/** Guarda o convite do navegador, que chega uma vez só, logo ao abrir o app. */
export function captureInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    promptEvent = event as InstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    promptEvent = null
    justInstalled = true
    notify()
  })
}

function isStandalone(): boolean {
  const { standalone } = navigator as Navigator & { standalone?: boolean }
  return standalone === true || Boolean(window.matchMedia?.('(display-mode: standalone)').matches)
}

function isIOS(): boolean {
  // O iPad se apresenta como Mac; a tela de toque entrega.
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
  )
}

function installState(): InstallState {
  if (justInstalled || isStandalone()) return 'installed'
  if (promptEvent) return 'ready'
  return isIOS() ? 'ios' : 'manual'
}

export function useInstallState(): InstallState {
  return useSyncExternalStore((onChange) => {
    listeners.add(onChange)
    return () => listeners.delete(onChange)
  }, installState)
}

/** Abre a janela de instalação. O convite só vale uma vez. */
export async function promptInstall(): Promise<void> {
  const event = promptEvent
  if (!event) return
  await event.prompt()
  await event.userChoice
  promptEvent = null
  notify()
}
