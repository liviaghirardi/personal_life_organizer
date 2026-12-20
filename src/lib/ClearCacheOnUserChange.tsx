import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { useAuth } from './auth'

/** Limpa o cache quando a conta muda (logout ou outra pessoa entrando no mesmo aparelho). */
export function ClearCacheOnUserChange() {
  const { user, loading } = useAuth()
  const qc = useQueryClient()
  const previous = useRef<string | null | undefined>(undefined)

  useEffect(() => {
    if (loading) return
    const current = user?.id ?? null
    if (previous.current !== undefined && previous.current !== current) qc.clear()
    previous.current = current
  }, [user?.id, loading, qc])

  return null
}
