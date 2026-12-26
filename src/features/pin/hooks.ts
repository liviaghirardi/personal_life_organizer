import { useEffect, useSyncExternalStore } from 'react'
import { useAuth } from '../../lib/auth'
import { hasPin, IDLE_MS, isLocked, lock, subscribe } from './pin'

export function usePin() {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  return {
    userId,
    enabled: useSyncExternalStore(subscribe, () => hasPin(userId)),
    locked: useSyncExternalStore(subscribe, () => isLocked(userId)),
  }
}

/** Fecha as seções depois de um tempo sem uso, inclusive com o app em segundo plano. */
export function useAutoLock() {
  useEffect(() => {
    let lastUse = Date.now()
    const check = () => {
      if (Date.now() - lastUse >= IDLE_MS) lock()
    }
    // Confere antes de contar o toque: o primeiro depois da pausa não mantém aberto.
    const onUse = () => {
      check()
      lastUse = Date.now()
    }
    const timer = setInterval(check, 15_000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pointerdown', onUse, true)
    window.addEventListener('keydown', onUse, true)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pointerdown', onUse, true)
      window.removeEventListener('keydown', onUse, true)
    }
  }, [])
}
