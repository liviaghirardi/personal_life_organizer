import type { ComponentProps } from 'react'
import { buttonClass, type ButtonLook } from './styles'

/** Botão com texto. Um Link com cara de botão usa `buttonClass`, de `styles.ts`. */
export function Button({
  variant,
  size,
  type = 'button',
  className = '',
  ...props
}: ComponentProps<'button'> & ButtonLook) {
  return (
    <button type={type} className={`${buttonClass({ variant, size })} ${className}`} {...props} />
  )
}
