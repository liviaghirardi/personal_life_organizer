import type { ReactNode } from 'react'

/** Classe dos campos de texto dos formulários. */
export const field = 'min-h-11 w-full rounded-xl border border-line bg-surface px-3'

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
        {label} {optional && <span className="text-muted/80">(opcional)</span>}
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
