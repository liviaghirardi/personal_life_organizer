import { Field } from '../../ui/Field'
import { field } from '../../ui/styles'
/** Campo de PIN: só números, sem mostrar o que foi digitado. */
export function PinField({
  id,
  label,
  value,
  onChange,
  error,
  autoFocus,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  autoFocus?: boolean
}) {
  return (
    <Field id={id} label={label} error={error}>
      <input
        id={id}
        type="password"
        inputMode="numeric"
        autoComplete="off"
        data-autofocus={autoFocus ? true : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        maxLength={8}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`${field} tracking-[0.3em]`}
      />
    </Field>
  )
}
