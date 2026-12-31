import type { KeyboardEvent, ReactNode } from 'react'

type TabsProps<T extends string> = {
  /** Começo dos ids: liga cada aba ao seu painel. */
  id: string
  /** O que as abas dividem, para leitores de tela. */
  label: string
  tabs: readonly { id: T; label: string }[]
  active: T
  onSelect: (id: T) => void
  className?: string
}

/** Abas: setas, Home e End trocam a aba. O conteúdo vai em um TabPanel com o mesmo id. */
export function Tabs<T extends string>({
  id,
  label,
  tabs,
  active,
  onSelect,
  className = '',
}: TabsProps<T>) {
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const last = tabs.length - 1
    const i = tabs.findIndex((t) => t.id === active)
    const next = {
      ArrowRight: i === last ? 0 : i + 1,
      ArrowLeft: i === 0 ? last : i - 1,
      Home: 0,
      End: last,
    }[e.key]
    if (next === undefined) return
    e.preventDefault()
    onSelect(tabs[next]!.id)
    document.getElementById(`${id}-aba-${tabs[next]!.id}`)?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={`relative flex max-w-full gap-1 overflow-x-auto rounded-xl bg-lilac-wash p-[3px] ${className}`}
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          id={`${id}-aba-${t.id}`}
          type="button"
          role="tab"
          aria-selected={active === t.id}
          aria-controls={`${id}-painel-${t.id}`}
          tabIndex={active === t.id ? 0 : -1}
          onClick={() => onSelect(t.id)}
          className={`min-h-10 shrink-0 rounded-[9px] px-3.5 text-[13px] whitespace-nowrap ${
            active === t.id
              ? 'bg-surface font-semibold shadow-sm'
              : 'font-medium text-ink-soft hover:text-deep-aubergine'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function TabPanel({
  id,
  active,
  className,
  children,
}: {
  id: string
  active: string
  className?: string
  children: ReactNode
}) {
  return (
    <div
      role="tabpanel"
      id={`${id}-painel-${active}`}
      aria-labelledby={`${id}-aba-${active}`}
      className={className}
    >
      {children}
    </div>
  )
}
