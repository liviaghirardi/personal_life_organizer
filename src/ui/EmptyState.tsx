import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card } from './Card'

/** Tela ou seção ainda sem nada: diz o que cabe ali e oferece o primeiro passo. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon
  title: ReactNode
  /** Uma ou duas frases sobre como começar. */
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <Card padded={false} className="flex flex-col items-center p-8 text-center">
      <Icon size={32} strokeWidth={1.4} aria-hidden="true" className="text-orchid" />
      <p className="mt-3 font-medium">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </Card>
  )
}
