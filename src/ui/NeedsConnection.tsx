import { type QueryKey, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useId } from 'react'
import { useOnline } from '../lib/offline/connection'

/**
 * Para as seções que não são guardadas no aparelho: sem internet e sem nada
 * carregado, explica em vez de ficar carregando para sempre.
 */
export function NeedsConnection({
  title,
  queryKey,
  level = 1,
  children,
}: {
  title: string
  queryKey: QueryKey
  level?: 1 | 2
  children: ReactNode
}) {
  const id = useId()
  const online = useOnline()
  const qc = useQueryClient()
  const loaded = qc.getQueriesData({ queryKey }).some(([, data]) => data !== undefined)
  if (online || loaded) return children

  const Heading = level === 1 ? 'h1' : 'h2'
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-2 rounded-card border border-line bg-surface p-5"
    >
      <Heading id={id} className="font-display text-lg font-semibold">
        {title}
      </Heading>
      <p className="text-sm text-muted">
        Esta parte precisa de internet. Para proteger seus dados, ela não fica guardada no aparelho.
      </p>
    </section>
  )
}
