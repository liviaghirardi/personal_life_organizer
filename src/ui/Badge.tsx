import type { ReactNode } from 'react'

const TONES = {
  /** Informação neutra ou o que ainda está longe. */
  lilac: 'bg-lavender-mist text-plum',
  /** Feito, em dia. */
  sage: 'bg-sage text-deep-aubergine',
  /** Pede atenção, sem pressa; é também a cor do que ficou para trás. */
  butter: 'bg-butter text-deep-aubergine',
  /** Hoje ou amanhã, limite ultrapassado, dado com problema. */
  rose: 'bg-rose-dust text-deep-aubergine',
  /** Já não conta. */
  neutral: 'bg-line-soft text-muted',
}

export type BadgeTone = keyof typeof TONES

/** Etiqueta curta. A cor só reforça: o texto precisa dizer tudo sozinho. */
export function Badge({
  tone = 'lilac',
  className = '',
  children,
}: {
  tone?: BadgeTone
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap tabular-nums ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  )
}
