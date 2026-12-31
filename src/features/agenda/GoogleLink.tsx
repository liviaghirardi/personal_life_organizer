import type { ReactNode } from 'react'
import type { GoogleEntry } from '../google-calendar/events'

/** Compromisso do Google: abre lá, porque aqui é só consulta. */
export function GoogleLink({
  entry: { event, calendar },
  time,
  className,
  fullText = false,
  children,
}: {
  entry: GoogleEntry
  time?: string
  className: string
  /** O conteúdo já diz tudo: o leitor de tela lê ele, em vez do resumo. */
  fullText?: boolean
  children: ReactNode
}) {
  const style = `border border-dashed border-line bg-surface ${className}`
  const label = [event.title, time, `Google, agenda ${calendar?.name ?? ''}`.trim()]
    .filter(Boolean)
    .join(', ')
  if (!event.link)
    return (
      <div title={label} className={style}>
        {children}
      </div>
    )
  return (
    <a
      href={event.link}
      target="_blank"
      rel="noreferrer"
      aria-label={fullText ? undefined : `${label} (abre em outra aba)`}
      title={label}
      className={`${style} hover:border-soft-lilac`}
    >
      {children}
    </a>
  )
}
