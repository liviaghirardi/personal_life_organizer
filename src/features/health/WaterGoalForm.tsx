import { type FormEvent, useId, useState } from 'react'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { useSaveDietSettings } from './hooks'

type Errors = Partial<Record<'goal' | 'glass', string>>

/** "2", "2,5", "1.5" litros → ml; null se não for um número. */
function litersToMl(text: string): number | null {
  const s = text.trim().replace(',', '.')
  if (!/^\d+(\.\d{1,3})?$/.test(s)) return null
  return Math.round(Number(s) * 1000)
}

/** Ajustar a meta diária de água e o tamanho do copo. */
export function WaterGoalForm({
  goalMl,
  glassMl,
  onClose,
}: {
  goalMl: number
  glassMl: number
  onClose: () => void
}) {
  const id = useId()
  const [goal, setGoal] = useState(() => String(goalMl / 1000).replace('.', ','))
  const [glass, setGlass] = useState(() => String(glassMl))
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const save = useSaveDietSettings()
  const toast = useToast()

  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found: Errors = {}
    const goalValue = litersToMl(goal)
    if (goalValue === null || goalValue < 250 || goalValue > 10000)
      found.goal = 'Use um valor entre 0,25 e 10 litros.'
    const glassValue = /^\d+$/.test(glass.trim()) ? Number(glass.trim()) : null
    if (glassValue === null || glassValue < 50 || glassValue > 2000)
      found.glass = 'Use um valor entre 50 e 2000 ml.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    try {
      await save.mutateAsync({ water_goal_ml: goalValue!, glass_ml: glassValue! })
      toast.show('Meta de água atualizada.')
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title="Meta de água" onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          A meta nova vale a partir de hoje; os dias anteriores ficam com a meta que tinham.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-goal`} label="Meta por dia (litros)" error={errors.goal}>
            <input
              {...a11y('goal')}
              data-autofocus
              inputMode="decimal"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              maxLength={6}
              className={field}
            />
          </Field>
          <Field id={`${id}-glass`} label="Tamanho do copo (ml)" error={errors.glass}>
            <input
              {...a11y('glass')}
              inputMode="numeric"
              value={glass}
              onChange={(e) => setGlass(e.target.value)}
              maxLength={4}
              className={field}
            />
          </Field>
        </div>

        {serverError && (
          <p role="alert" className="text-sm text-plum">
            {serverError}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={save.isPending}
            className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
          >
            {save.isPending ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
