import { useCallback, useEffect, useRef, useState } from 'react'

export type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error'

/**
 * Salvamento automático: junta as mudanças que chegam em sequência e salva
 * depois de `delay` ms sem mexer. `flush` salva já (ao trocar de página ou
 * sair). Se falhar, as mudanças voltam para a fila e a próxima tentativa
 * leva tudo.
 */
export function useAutosave<T extends object>(save: (changes: T) => Promise<unknown>, delay = 800) {
  const [status, setStatus] = useState<SaveStatus>('idle')
  const pending = useRef<T | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saving = useRef(false)
  const saveRef = useRef(save)
  const mounted = useRef(true)

  useEffect(() => {
    saveRef.current = save
  }, [save])

  const setIfMounted = (s: SaveStatus) => {
    if (mounted.current) setStatus(s)
  }

  const flush = useCallback(async (): Promise<void> => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
    }
    if (saving.current || !pending.current) return
    saving.current = true
    // Salva em sequência: o que chegar enquanto salva vai na próxima volta.
    while (pending.current) {
      const changes = pending.current
      pending.current = null
      setIfMounted('saving')
      try {
        await saveRef.current(changes)
      } catch {
        pending.current = { ...changes, ...(pending.current ?? {}) }
        saving.current = false
        setIfMounted('error')
        return
      }
    }
    saving.current = false
    setIfMounted('saved')
  }, [])

  const queue = useCallback(
    (changes: T) => {
      pending.current = { ...(pending.current ?? {}), ...changes } as T
      setStatus('pending')
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), delay)
    },
    [delay, flush],
  )

  // Ao sair (trocar de página, fechar a disciplina), salva o que faltou.
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      void flush()
    }
  }, [flush])

  return { queue, flush, status }
}
