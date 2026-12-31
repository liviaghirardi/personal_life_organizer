import type { ComponentProps } from 'react'
import { card } from './styles'

/** Superfície branca com borda. `padded={false}` quando o conteúdo cuida do próprio espaço. */
export function Card({
  as: Tag = 'div',
  padded = true,
  className = '',
  ...props
}: ComponentProps<'div'> & { as?: 'div' | 'section' | 'article'; padded?: boolean }) {
  return <Tag className={`${card} ${padded ? 'p-5' : ''} ${className}`} {...props} />
}
