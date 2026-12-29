import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { Budget } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { categoryKey, fromCents, moneyInput, parseMoney } from './finance'
import { useCreateBudget, useDeleteBudget, useUpdateBudget } from './hooks'

type Draft = { category: string; limit: string }
type Errors = Partial<Record<keyof Draft, string>>

function isDuplicate(err: unknown) {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505'
}

/** Criar ou editar o limite mensal de uma categoria. */
export function BudgetForm({
  budget,
  budgets,
  categories,
  onClose,
}: {
  budget?: Budget
  /** Todos os orçamentos, para avisar de categoria repetida antes de salvar. */
  budgets: Budget[]
  categories: string[]
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<Draft>(() => ({
    category: budget?.category ?? '',
    limit: budget ? moneyInput(budget.monthly_limit) : '',
  }))
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateBudget()
  const update = useUpdateBudget()
  const remove = useDeleteBudget()
  const toast = useToast()
  const saving = create.isPending || update.isPending

  // Só sugere categorias que ainda não têm orçamento.
  const taken = new Set(
    budgets.filter((b) => b.id !== budget?.id).map((b) => categoryKey(b.category)),
  )
  const suggestions = categories.filter((c) => !taken.has(categoryKey(c)))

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
    const category = draft.category.trim()
    if (!category) found.category = 'Escolha a categoria.'
    else if (taken.has(categoryKey(category)))
      found.category = 'Essa categoria já tem orçamento. Edite o que já existe.'
    if (!draft.limit.trim()) found.limit = 'Quanto você quer gastar no mês?'
    else if (parseMoney(draft.limit) === null) found.limit = 'Use um valor como 300,00.'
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
      category: draft.category.trim(),
      monthly_limit: fromCents(parseMoney(draft.limit) ?? 0),
    }
    try {
      if (budget) {
        await update.mutateAsync({ id: budget.id, changes: values })
        toast.show('Orçamento atualizado.')
      } else {
        const position = budgets.reduce((max, b) => Math.max(max, b.position + 1), 0)
        await create.mutateAsync({ ...values, position })
        toast.show('Orçamento criado.')
      }
      onClose()
    } catch (err) {
      if (isDuplicate(err)) {
        setErrors({ category: 'Essa categoria já tem orçamento. Edite o que já existe.' })
        document.getElementById(`${id}-category`)?.focus()
      } else {
        setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
      }
    }
  }

  async function onDelete() {
    if (!budget) return
    try {
      await remove.mutateAsync(budget.id)
      toast.show('Orçamento excluído. Os lançamentos continuam como estão.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={budget ? 'Editar orçamento' : 'Novo orçamento'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          Um limite por mês para a categoria. O LUNÉ soma as saídas com essa categoria e avisa
          quando estiver perto.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-category`} label="Categoria" error={errors.category}>
            <input
              {...a11y('category')}
              data-autofocus
              list={`${id}-categories`}
              value={draft.category}
              onChange={(e) => set('category')(e.target.value)}
              maxLength={60}
              placeholder="Ex.: Alimentação"
              className={field}
            />
            <datalist id={`${id}-categories`}>
              {suggestions.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field id={`${id}-limit`} label="Limite por mês (R$)" error={errors.limit}>
            <input
              {...a11y('limit')}
              inputMode="decimal"
              value={draft.limit}
              onChange={(e) => set('limit')(e.target.value)}
              maxLength={16}
              placeholder="0,00"
              className={field}
            />
          </Field>
        </div>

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
              Excluir o orçamento de {budget?.category}? Os lançamentos continuam como estão.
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
            {budget ? (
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
