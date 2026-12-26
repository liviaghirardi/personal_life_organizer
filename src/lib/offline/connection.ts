import { onlineManager } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

/** A ação não chegou ao servidor por falta de conexão. */
export class ConnectionError extends Error {
  override name = 'ConnectionError'
}

const NETWORK_MESSAGE =
  /failed to fetch|networkerror|network request failed|load failed|fetch failed|network connection was lost/i

/** true quando o pedido nem chegou ao servidor (e não quando ele recusou). */
export function isNetworkError(error: unknown): boolean {
  if (error instanceof ConnectionError) return true
  const { name, message } = (error ?? {}) as { name?: string; message?: string }
  return name === 'AuthRetryableFetchError' || NETWORK_MESSAGE.test(message ?? '')
}

/**
 * O aparelho pode dizer que tem rede sem ter internet (Wi-Fi sem sinal, por
 * exemplo). Um pedido que não chega ao servidor também conta como sem conexão.
 */
export function reportNetworkError() {
  onlineManager.setOnline(false)
}

/**
 * fetch do Supabase que avisa logo na primeira falha de rede: o cliente ainda
 * tenta de novo por alguns segundos antes de desistir.
 */
export const watchedFetch: typeof fetch = async (input, init) => {
  try {
    return await fetch(input, init)
  } catch (error) {
    if (isNetworkError(error)) reportNetworkError()
    throw error
  }
}

const PROBE_MS = 15_000
/** Uma falha isolada não deve deixar o app parado até a próxima verificação. */
const FIRST_PROBE_MS = 2_000

/** Acompanha a conexão desde a abertura do app e descobre quando ela volta. */
export function watchConnection() {
  onlineManager.setOnline(navigator.onLine)
  const probe = async () => {
    if (onlineManager.isOnline() || !navigator.onLine || document.hidden) return
    try {
      // Qualquer resposta serve: só importa se o servidor foi alcançado.
      await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/health`, {
        headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
      })
      onlineManager.setOnline(true)
    } catch {
      // Ainda sem conexão: tenta de novo na próxima volta.
    }
  }
  setInterval(() => void probe(), PROBE_MS)
  onlineManager.subscribe((online) => {
    if (!online) setTimeout(() => void probe(), FIRST_PROBE_MS)
  })
  document.addEventListener('visibilitychange', () => void probe())
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    (onChange) => onlineManager.subscribe(onChange),
    () => onlineManager.isOnline(),
  )
}
