import { shortDate } from './finance'
import { Field, field } from '../studies/Field'
import type { useAccountChoice } from './hooks'

/** De qual conta sai ou em qual entra. Não aparece enquanto não há contas. */
export function AccountField({
  id,
  label = 'Conta',
  choice,
  date,
}: {
  id: string
  label?: string
  choice: ReturnType<typeof useAccountChoice>
  /** Dia do lançamento, para avisar quando ele não muda o saldo. */
  date?: string
}) {
  const { accounts, value, onChange } = choice
  if (accounts.length === 0) return null
  const account = accounts.find((a) => a.id === value)
  const early = Boolean(account && date && date < account.starting_on)
  return (
    <Field id={id} label={label}>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={early ? `${id}-hint` : undefined}
        className={field}
      >
        <option value="">Sem conta</option>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
      {early && account && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          O saldo desta conta começa em {shortDate(account.starting_on)}. Um lançamento anterior não
          muda o saldo.
        </p>
      )}
    </Field>
  )
}
