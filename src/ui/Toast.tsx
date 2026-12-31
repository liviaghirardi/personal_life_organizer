import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { ToastContext } from './useToast'

/** Mensagens curtas de confirmação, anunciadas para leitores de tela. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<{ text: string; key: number } | null>(null)
  const show = useCallback((text: string) => setMessage({ text, key: Date.now() }), [])

  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => setMessage(null), 3000)
    return () => clearTimeout(t)
  }, [message])

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <div
        role="status"
        aria-live="polite"
        aria-label="Avisos"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom)+88px)] z-50 flex justify-center px-5 md:bottom-28"
      >
        {message && (
          <span
            key={message.key}
            className="animate-rise rounded-xl bg-deep-aubergine px-4 py-2.5 text-sm text-on-accent shadow-lg"
          >
            {message.text}
          </span>
        )}
      </div>
    </ToastContext.Provider>
  )
}
