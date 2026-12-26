import { type FormEvent, useId, useState } from 'react'
import type { Meal } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { useAddManyToShopping, usePendingShopping } from './hooks'
import { capitalize, parseIngredients } from './shopping'

/** Escolher quais ingredientes de uma refeição vão para a lista de compras. */
export function IngredientsForm({ meal, onClose }: { meal: Meal; onClose: () => void }) {
  const id = useId()
  const pending = usePendingShopping()
  const [ingredients] = useState(() => parseIngredients(meal.notes).map(capitalize))
  const inList = new Set((pending.data ?? []).map((i) => i.name.trim().toLocaleLowerCase('pt-BR')))
  const [selected, setSelected] = useState<Set<string>>(() => new Set(ingredients))
  const [serverError, setServerError] = useState<string | null>(null)
  const add = useAddManyToShopping()
  const toast = useToast()

  const chosen = ingredients.filter(
    (name) => selected.has(name) && !inList.has(name.toLocaleLowerCase('pt-BR')),
  )

  function toggle(name: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (chosen.length === 0) return
    setServerError(null)
    try {
      await add.mutateAsync(
        chosen.map((name) => ({
          name,
          source: 'dieta' as const,
          meal_id: meal.id,
          category: 'Alimentação',
        })),
      )
      toast.show(
        chosen.length === 1
          ? '1 item na lista de compras.'
          : `${chosen.length} itens na lista de compras.`,
      )
      onClose()
    } catch {
      setServerError('Não deu para adicionar agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={`Comprar para ${meal.name}`} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {ingredients.length === 0 ? (
          <p className="text-sm text-muted">
            Escreva o que você come nessa refeição, separado por vírgulas, para mandar os
            ingredientes para a lista.
          </p>
        ) : (
          <fieldset>
            <legend className="text-sm text-muted">Marque o que precisa comprar</legend>
            <ul className="mt-2">
              {ingredients.map((name, i) => {
                const already = inList.has(name.toLocaleLowerCase('pt-BR'))
                return (
                  <li key={name}>
                    <label
                      htmlFor={`${id}-${i}`}
                      className="flex min-h-11 cursor-pointer items-center gap-3"
                    >
                      <input
                        id={`${id}-${i}`}
                        type="checkbox"
                        checked={already || selected.has(name)}
                        disabled={already}
                        onChange={() => toggle(name)}
                        className="size-5 accent-plum"
                      />
                      <span className={already ? 'text-muted' : ''}>
                        {name}
                        {already && <span className="text-sm"> (já está na lista)</span>}
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </fieldset>
        )}

        {serverError && (
          <p role="alert" className="text-sm text-plum">
            {serverError}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm">
            {ingredients.length === 0 ? 'Fechar' : 'Cancelar'}
          </button>
          {ingredients.length > 0 && (
            <button
              type="submit"
              disabled={add.isPending || chosen.length === 0}
              className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
            >
              {add.isPending ? 'Adicionando…' : 'Pôr na lista'}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  )
}
