import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { SkincareProduct, SkincareStep } from '../../lib/db'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Field, Input, Select } from '../../ui/Field'
import { useToast } from '../../ui/useToast'
import { useCreateSkincareStep, useDeleteSkincareStep, useUpdateSkincareStep } from './hooks'
import { ROUTINE_LABELS, type Routine } from './skincare'

/** Criar ou editar um passo da rotina da manhã ou da noite. */
export function StepForm({
  step,
  routine,
  steps,
  products,
  onClose,
}: {
  step?: SkincareStep
  routine: Routine
  /** Todos os passos, para pôr o novo no fim da rotina. */
  steps: SkincareStep[]
  /** Produtos em uso, para escolher o do passo. */
  products: SkincareProduct[]
  onClose: () => void
}) {
  const id = useId()
  const [name, setName] = useState(step?.name ?? '')
  const [chosenRoutine, setChosenRoutine] = useState<Routine>(step?.routine ?? routine)
  const [productId, setProductId] = useState(step?.product_id ?? '')
  const [error, setError] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateSkincareStep()
  const update = useUpdateSkincareStep()
  const remove = useDeleteSkincareStep()
  const toast = useToast()
  const saving = create.isPending || update.isPending

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError('Dê um nome ao passo.')
      document.getElementById(`${id}-name`)?.focus()
      return
    }
    setError(null)
    setServerError(null)
    const position = steps
      .filter((s) => s.routine === chosenRoutine && s.id !== step?.id)
      .reduce((max, s) => Math.max(max, s.position + 1), 0)
    const values = { name: name.trim(), routine: chosenRoutine, product_id: productId || null }
    try {
      if (step) {
        await update.mutateAsync({
          id: step.id,
          changes: chosenRoutine === step.routine ? values : { ...values, position },
        })
        toast.show('Passo atualizado.')
      } else {
        await create.mutateAsync({ ...values, position })
        toast.show('Passo na rotina.')
      }
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  async function onDelete() {
    if (!step) return
    try {
      await remove.mutateAsync(step.id)
      toast.show('Passo tirado da rotina.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={step ? 'Editar passo' : 'Novo passo'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_9rem]">
          <Field id={`${id}-name`} label="Passo" error={error ?? undefined}>
            <Input
              id={`${id}-name`}
              data-autofocus
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setError(null)
              }}
              maxLength={80}
              placeholder="Ex.: Limpeza, sérum, protetor"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-name-error` : undefined}
            />
          </Field>
          <Field id={`${id}-routine`} label="Rotina">
            <Select
              id={`${id}-routine`}
              value={chosenRoutine}
              onChange={(e) => setChosenRoutine(e.target.value as Routine)}
            >
              {(Object.keys(ROUTINE_LABELS) as Routine[]).map((r) => (
                <option key={r} value={r}>
                  {ROUTINE_LABELS[r]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field id={`${id}-product`} label="Produto" optional>
          <Select
            id={`${id}-product`}
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
          >
            <option value="">Nenhum</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.brand ? `${p.name} (${p.brand})` : p.name}
              </option>
            ))}
            {productId && !products.some((p) => p.id === productId) && (
              <option value={productId}>Produto que acabou</option>
            )}
          </Select>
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
            <p className="text-sm">Tirar {step?.name} da rotina?</p>
            <div className="flex justify-end gap-2">
              <Button onClick={() => setConfirmingDelete(false)} variant="quiet">
                Manter
              </Button>
              <Button onClick={onDelete} disabled={remove.isPending}>
                {remove.isPending ? 'Excluindo…' : 'Excluir'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {step ? (
              <Button onClick={() => setConfirmingDelete(true)} variant="danger" size="sm">
                <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
                Excluir
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button onClick={onClose} variant="quiet">
                Cancelar
              </Button>
              <Button type="submit" disabled={saving} size="lg">
                {saving ? 'Salvando…' : 'Salvar'}
              </Button>
            </div>
          </div>
        )}
      </form>
    </Dialog>
  )
}
