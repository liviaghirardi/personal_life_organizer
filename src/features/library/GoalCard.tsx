import { Star } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { Goal } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { ProgressBar } from '../studies/ProgressBar'
import { FormActions, ServerError } from './bits'
import { useBookGoal, useSaveBookGoal } from './hooks'
import { goalMessage, parseCount } from './library'

/** Meta de livros do ano, contada pelos livros terminados nele. */
export function GoalCard({ year, done }: { year: number; done: number }) {
  const goal = useBookGoal(year)
  const [editing, setEditing] = useState(false)
  const target = goal.data?.target_value ?? null

  return (
    <section
      aria-labelledby="meta-livros"
      className="flex flex-col gap-3 rounded-card border border-line bg-surface p-5"
    >
      <h2 id="meta-livros" className="text-sm text-muted">
        Meta de {year}
      </h2>
      {goal.isError ? (
        <div className="text-sm">
          <p>Não deu para carregar sua meta agora.</p>
          <button
            type="button"
            onClick={() => void goal.refetch()}
            className="min-h-11 font-medium text-plum"
          >
            Tentar de novo
          </button>
        </div>
      ) : goal.isPending ? (
        <p className="text-muted">Carregando…</p>
      ) : (
        <>
          <p>
            <span className="text-3xl font-medium tabular-nums">{done}</span>{' '}
            <span className="text-sm text-muted">
              {target
                ? `de ${target} ${target === 1 ? 'livro' : 'livros'}`
                : `${done === 1 ? 'livro lido' : 'livros lidos'} este ano`}
            </span>
          </p>
          {target ? (
            <>
              <ProgressBar
                progress={{
                  done,
                  total: target,
                  percent: Math.min(100, Math.floor((done / target) * 100)),
                }}
                label="Lidos no ano"
              />
              <p className="flex items-start gap-2 text-sm">
                <Star
                  size={16}
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 fill-soft-lilac text-soft-lilac"
                />
                {goalMessage(done, target)}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted">Quantos livros você gostaria de ler em {year}?</p>
          )}
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="min-h-11 self-start rounded-xl border border-line px-4 text-sm text-plum hover:border-soft-lilac"
          >
            {target ? 'Mudar meta' : 'Definir meta'}
          </button>
        </>
      )}
      {editing && (
        <GoalForm year={year} goal={goal.data ?? null} onClose={() => setEditing(false)} />
      )}
    </section>
  )
}

function GoalForm({
  year,
  goal,
  onClose,
}: {
  year: number
  goal: Goal | null
  onClose: () => void
}) {
  const id = useId()
  const [text, setText] = useState(goal?.target_value?.toString() ?? '')
  const [error, setError] = useState<string>()
  const [failed, setFailed] = useState(false)
  const save = useSaveBookGoal()
  const toast = useToast()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const target = parseCount(text, 1000)
    if (!target) {
      setError('Use um número inteiro, como 12.')
      document.getElementById(`${id}-target`)?.focus()
      return
    }
    setError(undefined)
    setFailed(false)
    try {
      await save.mutateAsync({ year, target, goal })
      toast.show('Meta salva.')
      onClose()
    } catch {
      setFailed(true)
    }
  }

  return (
    <Dialog title={`Meta de livros de ${year}`} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field id={`${id}-target`} label="Quantos livros" error={error}>
          <input
            id={`${id}-target`}
            data-autofocus
            inputMode="numeric"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={4}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-target-error` : undefined}
            className={field}
          />
        </Field>
        <ServerError show={failed} />
        <FormActions saving={save.isPending} onClose={onClose} />
      </form>
    </Dialog>
  )
}
