import type { ComponentProps } from 'react'

/** Caixa de marcar nativa. O rótulo fica com quem usa: um <label> em volta ou aria-label. */
export function Checkbox({
  size = 'sm',
  className = '',
  ...props
}: Omit<ComponentProps<'input'>, 'type' | 'size'> & { size?: 'sm' | 'md' }) {
  return (
    <input
      type="checkbox"
      className={`shrink-0 accent-plum ${size === 'md' ? 'size-5' : 'size-4'} ${className}`}
      {...props}
    />
  )
}
