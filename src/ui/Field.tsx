import type { ComponentProps, ReactNode } from 'react'
import { field } from './styles'

/** Rótulo, campo e mensagem de erro ligada ao campo. */
export function Field({
  id,
  label,
  error,
  optional,
  children,
}: {
  id: string
  label: string
  error?: string
  optional?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm text-muted">
        {label} {optional && <span className="text-muted">(opcional)</span>}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm text-plum">
          {error}
        </p>
      )}
    </div>
  )
}

export function Input({ className = '', ...props }: ComponentProps<'input'>) {
  return <input className={`${field} ${className}`} {...props} />
}

export function Select({ className = '', ...props }: ComponentProps<'select'>) {
  return <select className={`${field} ${className}`} {...props} />
}
