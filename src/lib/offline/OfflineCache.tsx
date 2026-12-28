import {
  type MutationCacheNotifyEvent,
  onlineManager,
  type QueryClient,
  useQueryClient,
} from '@tanstack/react-query'
import { type ReactNode, useEffect, useState } from 'react'
import { SplashScreen } from '../../ui/SplashScreen'
import { useAuth } from '../auth'
import { isOfflineAction } from './actions'
import { applyCopy, forgetOthers, readCopy, saveCopy } from './storage'

const SAVE_DELAY_MS = 500
/** Se o armazenamento do aparelho travar, o app abre assim mesmo. */
const RESTORE_TIMEOUT_MS = 3000

/**
 * Guarda no aparelho os últimos dados e as ações por enviar, e recupera tudo
 * antes de mostrar as telas.
 */
export function OfflineCache({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const qc = useQueryClient()
  const userId = user?.id ?? null
  const [restoredFor, setRestoredFor] = useState<string | null>(null)

  useEffect(() => {
    if (loading) return
    // Sem armazenamento (navegação privada, por exemplo), o app segue sem cópia.
    void forgetOthers(userId).catch(() => {})
    if (!userId) return

    let active = true
    let stop = () => {}
    const timeout = setTimeout(() => setRestoredFor(userId), RESTORE_TIMEOUT_MS)
    void readCopy(userId)
      .catch(() => null)
      .then((copy) => {
        if (!active) return
        clearTimeout(timeout)
        if (copy) applyCopy(qc, copy)
        stop = keepSaving(userId, qc)
        setRestoredFor(userId)
        if (onlineManager.isOnline()) void qc.resumePausedMutations()
      })
    return () => {
      active = false
      clearTimeout(timeout)
      stop()
      setRestoredFor(null)
    }
  }, [userId, loading, qc])

  return userId && restoredFor !== userId ? <SplashScreen /> : children
}

/** Salva pouco depois de cada mudança, e na hora quando o app sai da tela. */
function keepSaving(userId: string, qc: QueryClient) {
  let timer: ReturnType<typeof setTimeout> | null = null
  const save = () => {
    if (timer) clearTimeout(timer)
    timer = null
    void saveCopy(userId, qc).catch(() => {})
  }
  const schedule = (event: { type: string }) => {
    if (!['added', 'updated', 'removed'].includes(event.type)) return
    timer ??= setTimeout(save, SAVE_DELAY_MS)
  }
  // Uma ação que terminou sai da cópia já: se o app fosse recarregado antes, ela
  // seria reenviada e poria o conteúdo antigo por cima do que veio depois.
  const onMutation = (event: MutationCacheNotifyEvent) => {
    const settled =
      event.type === 'updated' &&
      (event.action.type === 'success' || event.action.type === 'error') &&
      isOfflineAction(event.mutation)
    if (settled) save()
    else schedule(event)
  }
  const onHide = () => {
    if (document.hidden && timer) save()
  }
  const stops = [
    qc.getQueryCache().subscribe(schedule),
    qc.getMutationCache().subscribe(onMutation),
  ]
  document.addEventListener('visibilitychange', onHide)
  return () => {
    if (timer) clearTimeout(timer)
    stops.forEach((s) => s())
    document.removeEventListener('visibilitychange', onHide)
  }
}
