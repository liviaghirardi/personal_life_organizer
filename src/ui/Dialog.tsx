import { X } from 'lucide-react'
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef } from 'react'

type DialogProps = {
  title: string
  onClose: () => void
  children: ReactNode
  /** Largura máxima no computador. */
  size?: 'md' | 'lg'
}

const FOCUSABLE =
  'button:not([disabled]), textarea, input:not([type="hidden"]):not(.sr-only), select, a[href], [tabindex]:not([tabindex="-1"])'

/**
 * Janela modal: de baixo para cima no celular, centralizada no computador.
 * Prende o foco, fecha com Esc ou tocando fora e devolve o foco a quem abriu.
 * O primeiro elemento com data-autofocus recebe o foco ao abrir.
 */
export function Dialog({ title, onClose, children, size = 'md' }: DialogProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    const target =
      panel?.querySelector<HTMLElement>('[data-autofocus]') ??
      panel?.querySelector<HTMLElement>(FOCUSABLE)
    target?.focus()
    return () => {
      if (opener?.isConnected) opener.focus()
    }
  }, [])

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key === 'Tab' && panelRef.current) {
      const focusable = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last?.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first?.focus()
      }
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center md:items-center">
      <div
        className="absolute inset-0 animate-fade bg-scrim"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className={`relative max-h-[90dvh] w-full animate-slide-up overflow-y-auto rounded-t-[22px] bg-surface pb-safe shadow-xl md:rounded-[22px] md:pb-0 ${
          size === 'lg' ? 'md:max-w-2xl' : 'md:max-w-lg'
        }`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between bg-surface px-5 pt-5 pb-1">
          <h2 id={titleId} className="font-display text-lg font-semibold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-2 text-muted hover:bg-porcelain"
          >
            <X size={20} strokeWidth={1.6} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}
