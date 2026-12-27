import { useEffect } from 'react'
import { useAuth } from '../../lib/auth'
import { syncPush } from './push'

/** Confere a inscrição deste aparelho ao abrir o app e ao trocar de conta. */
export function PushSync() {
  const userId = useAuth().user?.id
  useEffect(() => {
    if (userId) void syncPush()
  }, [userId])
  return null
}
