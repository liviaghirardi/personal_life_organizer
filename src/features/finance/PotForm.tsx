import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { SavingsPot } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { fromCents, moneyInput, parseMoney } from './finance'
import { useCreatePot, useDeletePot, useUpdatePot } from './hooks'

type Draft = { name: string; starting: string }
type Errors = Partial<Record<keyof Draft, string>>

function isDuplicate(err: unknown) {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505'
}

const DUPLICATE = 'Já existe um cofrinho com esse nome.'

/** Criar ou editar um cofrinho: um nome e quanto já tem dentro. */
export function PotForm({
  pot,
  pots,
  onClose,
}: {
  pot?: SavingsPot
  /** Todos os cofrinhos, para a posição e para avisar de nome repetido. */
  pots: SavingsPot[]
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<Draft>(() => ({
    name: pot?.name ?? '',
    starting: pot && pot.starting_amount > 0 ? moneyInput(pot.starting_amount) : '',
  }))
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreatePot()
  const update = useUpdatePot()
  const remove = useDeletePot()
  const toast = useToast()
  const saving = create.isPending || update.isPending

  const set = (key: keyof Draft) => (value: string) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setErrors((e) => (key in e ? { ...e, [key]: undefined } : e))
  }
  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  function validate(): Errors {
    const found: Errors = {}
    const name = draft.name.trim()
    if (!name) found.name = 'Dê um nome ao cofrinho.'
    else if (
      pots.some((g) => g.id !== pot?.id && g.name.trim().toLowerCase() === name.toLowerCase())
    )
      found.name = DUPLICATE
    if (draft.starting.trim() && parseMoney(draft.starting) === null)
      found.starting = 'Use um valor como 500,00, ou deixe em branco.'
    return found
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found = validate()
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const values = {
      name: draft.name.trim(),
      starting_amount: draft.starting.trim() ? fromCents(parseMoney(draft.starting) ?? 0) : 0,
    }
    try {
      if (pot) {
        await update.mutateAsync({ id: pot.id, changes: values })
        toast.show('Cofrinho atualizado.')
      } else {
        const position = pots.reduce((max, g) => Math.max(max, g.position + 1), 0)
        await create.mutateAsync({ ...values, position })
        toast.show('Cofrinho criado.')
      }
      onClose()
    } catch (err) {
      if (isDuplicate(err)) {
        setErrors({ name: DUPLICATE })
        document.getElementById(`${id}-name`)?.focus()
      } else {
        setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
      }
    }
  }

  async function onDelete() {
    if (!pot) return
    try {
      await remove.mutateAsync(pot.id)
      toast.show('Cofrinho excluído. O que foi guardado continua como reserva.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={pot ? 'Editar cofrinho' : 'Novo cofrinho'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          Um lugar para separar dinheiro, sem meta nem prazo. Guardar aqui não conta como gasto.
        </p>
        <Field id={`${id}-name`} label="Nome" error={errors.name}>
          <input
            {...a11y('name')}
            data-autofocus
            value={draft.name}
            onChange={(e) => set('name')(e.target.value)}
            maxLength={200}
            placeholder="Ex.: Viagem, presentes, imprevistos"
            className={field}
          />
        </Field>
        <Field
          id={`${id}-starting`}
          label={pot ? 'Valor inicial (R$)' : 'Quanto já tem nele (R$)'}
          optional
          error={errors.starting}
        >
          <input
            {...a11y('starting')}
            inputMode="decimal"
            value={draft.starting}
            onChange={(e) => set('starting')(e.target.value)}
            maxLength={16}
            placeholder="0,00"
            className={field}
          />
        </Field>

        {serverError && (
          <p role="alert" className="text-sm text-plum">
            {serverError}
          </p>
        )}

        {confirmingDelete ? (
          <div
            role="group"
            aria-label="Confirmar exclusão"
            className="flex flex-col gap-3 rounded-xl border border-rose-dust/60 bg-rose-dust/10 p-3"
          >
            <p className="text-sm">
              Excluir o cofrinho {pot?.name}? O que você guardou depois de criar continua como
              reserva, em “Sem cofrinho”. O valor inicial deixa de aparecer.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="min-h-11 rounded-xl px-4 text-sm"
              >
                Manter
              </button>
              <button
                type="button"
                onClick={onDelete}
                disabled={remove.isPending}
                className="min-h-11 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
              >
                {remove.isPending ? 'Excluindo…' : 'Excluir'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {pot ? (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-plum hover:bg-rose-dust/15"
              >
                <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
                Excluir
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm">
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
              >
                {saving ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </div>
        )}
      </form>
    </Dialog>
  )
}
