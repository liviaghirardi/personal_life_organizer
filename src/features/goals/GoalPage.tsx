import { ChevronLeft, Pencil, Plus, Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { todayISO } from '../../lib/dates'
import type { GoalCheckin } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { celebrate } from '../../ui/celebrate'
import { useToast } from '../../ui/useToast'
import { shortDate } from '../career/feedbacks'
import { AREA_LABELS } from '../items/areas'
import { Field, field } from '../studies/Field'
import { GoalForm } from './GoalForm'
import {
  childrenOf,
  formatNumber,
  type GoalWithCheckins,
  isYesNo,
  monthName,
  newestCheckins,
  parseNumber,
  reachesTarget,
} from './goals'
import {
  useCreateCheckin,
  useDeleteCheckin,
  useDeleteGoal,
  useGoals,
  useGoalStates,
  useGoalYear,
} from './hooks'
import { GoalCheckbox, GoalRow, Ring } from './parts'

const card = 'rounded-card border border-line bg-surface p-5'

/** Uma meta com o progresso, as metas do mês e os check-ins. */
export function GoalPage() {
  const { id = '' } = useParams()
  const year = useGoalYear(id)
  const goals = useGoals(year.data)
  const goal = goals.data?.find((g) => g.id === id)
  const failed = year.isError ? year : goals.isError ? goals : null

  return (
    <section aria-labelledby="meta-titulo">
      <Link
        to={
          goal
            ? `/metas?mes=${goal.period === 'mes' ? goal.period_start.slice(0, 7) : `${year.data}-${todayISO().slice(5, 7)}`}`
            : '/metas'
        }
        className="inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-plum"
      >
        <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />
        Metas
      </Link>
      {goal ? (
        <GoalView key={goal.id} goal={goal} goals={goals.data ?? []} />
      ) : failed ? (
        <div className={`${card} mt-2`}>
          <h1 id="meta-titulo" className="text-base">
            Não deu para carregar a meta agora.
          </h1>
          <button
            type="button"
            onClick={() => void failed.refetch()}
            className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </div>
      ) : year.data === null || goals.data ? (
        <>
          <h1 id="meta-titulo" className="mt-2 font-display text-2xl font-semibold">
            Meta não encontrada
          </h1>
          <p className="mt-2 text-muted">Ela pode ter sido excluída.</p>
        </>
      ) : (
        <p id="meta-titulo" role="status" className="text-muted">
          Carregando a meta…
        </p>
      )}
    </section>
  )
}

function GoalView({ goal: g, goals }: { goal: GoalWithCheckins; goals: GoalWithCheckins[] }) {
  const [open, setOpen] = useState<'edit' | 'split' | 'delete' | null>(null)
  const states = useGoalStates(goals)
  const state = states.get(g.id)
  const parent = goals.find((p) => p.id === g.parent_id)
  const children = childrenOf(goals, g.id)
  const month = g.period_start.slice(0, 7)
  const year = month.slice(0, 4)
  // Ao dividir, começa pelo mês atual quando a meta é deste ano.
  const today = todayISO()
  const splitMonth = today.startsWith(year) ? today.slice(0, 7) : month

  return (
    <div className="mt-1 flex flex-col gap-5">
      <header className="flex flex-col gap-3">
        <p className="text-sm text-muted">
          {g.period === 'ano' ? `Meta de ${year}` : `Meta de ${monthName(month)} de ${year}`} ·{' '}
          {AREA_LABELS[g.area]}
        </p>
        <div className="flex items-center gap-4">
          {state && <Ring state={state} label="Progresso" />}
          <div className="min-w-0 flex-1">
            <h1
              id="meta-titulo"
              className="font-display text-2xl leading-tight font-semibold break-words md:text-3xl"
            >
              {g.title}
            </h1>
            <p className="text-sm text-muted">
              {g.achieved_on ? `Alcançada em ${shortDate(g.achieved_on)}` : state?.text}
            </p>
          </div>
          {isYesNo(g) && <GoalCheckbox goal={g} />}
        </div>
        {parent && (
          <p className="text-sm text-muted">
            Faz parte de{' '}
            <Link to={`/metas/${parent.id}`} className="text-plum hover:underline">
              {parent.title}
            </Link>
          </p>
        )}
        {g.description && <p className="break-words whitespace-pre-line">{g.description}</p>}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setOpen('edit')}
            className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm hover:border-soft-lilac"
          >
            <Pencil size={15} strokeWidth={1.6} aria-hidden="true" />
            Editar
          </button>
          <button
            type="button"
            onClick={() => setOpen('delete')}
            aria-label="Excluir meta"
            className="flex size-11 items-center justify-center rounded-xl text-plum hover:bg-rose-dust/15"
          >
            <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </div>
      </header>

      {g.period === 'ano' && (
        <section aria-labelledby="partes-titulo" className={card}>
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <h2 id="partes-titulo" className="font-display text-base font-semibold">
              Metas do mês
            </h2>
            <button
              type="button"
              onClick={() => setOpen('split')}
              className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
            >
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              Adicionar mês
            </button>
          </div>
          {children.length === 0 ? (
            <p className="mt-1 text-sm text-muted">
              Dividir em partes menores ajuda. O que dá para fazer num mês?
            </p>
          ) : (
            <ul>
              {children.map((c) => {
                const childState = states.get(c.id)
                return (
                  childState && (
                    <GoalRow
                      key={c.id}
                      goal={c}
                      state={{
                        ...childState,
                        text: `${monthName(c.period_start.slice(0, 7))} · ${childState.text}`,
                      }}
                    />
                  )
                )
              })}
            </ul>
          )}
        </section>
      )}

      <Checkins goal={g} />

      {open === 'edit' && (
        <GoalForm goal={g} goals={goals} month={month} onClose={() => setOpen(null)} />
      )}
      {open === 'split' && (
        <GoalForm
          goals={goals}
          period="mes"
          month={splitMonth}
          parent={g}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'delete' && (
        <DeleteGoal goal={g} hasChildren={children.length > 0} onClose={() => setOpen(null)} />
      )}
    </div>
  )
}

function Checkins({ goal }: { goal: GoalWithCheckins }) {
  const id = useId()
  // Hábito, leitura e finanças já contam sozinhos: o check-in deles é só a anotação.
  const withValue = goal.source === 'manual' && goal.target_value !== null
  const [value, setValue] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(todayISO())
  const [error, setError] = useState<string>()
  const create = useCreateCheckin()
  const toast = useToast()
  const list = newestCheckins(goal.goal_checkins)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (create.isPending) return
    const button = e.currentTarget.querySelector('[type="submit"]')
    const parsed = withValue && value.trim() ? parseNumber(value) : null
    const problem =
      withValue && value.trim() && parsed === null
        ? 'Use um número, como 26 ou 26,5.'
        : parsed === null && !note.trim()
          ? withValue
            ? 'Conte quanto já fez ou escreva como está indo.'
            : 'Escreva como está indo.'
          : undefined
    setError(problem)
    if (problem) {
      document.getElementById(`${id}-${withValue ? 'value' : 'note'}`)?.focus()
      return
    }
    const checkin = { checked_on: date || todayISO(), value: parsed }
    const reached = reachesTarget(goal, checkin)
    try {
      await create.mutateAsync({ goal_id: goal.id, ...checkin, note: note.trim() || null })
      if (reached && button) celebrate(button)
      toast.show(
        reached ? 'Meta alcançada. Mais uma estrela no seu mural!' : 'Check-in registrado.',
      )
      setValue('')
      setNote('')
    } catch {
      toast.show('Não deu para salvar agora. Tente de novo.')
    }
  }

  return (
    <section aria-labelledby="checkins-titulo" className={card}>
      <h2 id="checkins-titulo" className="font-display text-base font-semibold">
        Check-ins
      </h2>
      <form onSubmit={onSubmit} noValidate className="mt-3 flex flex-col gap-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {withValue && (
            <Field
              id={`${id}-value`}
              label={`Total até agora${goal.unit ? ` (${goal.unit})` : ''}`}
              error={error}
            >
              <input
                id={`${id}-value`}
                inputMode="decimal"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                maxLength={12}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-value-error` : undefined}
                className={field}
              />
            </Field>
          )}
          <Field id={`${id}-date`} label="Dia">
            <input
              id={`${id}-date`}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={field}
            />
          </Field>
        </div>
        <Field
          id={`${id}-note`}
          label="Como está indo"
          optional={withValue}
          error={withValue ? undefined : error}
        >
          <textarea
            id={`${id}-note`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            maxLength={5000}
            aria-invalid={!withValue && error ? true : undefined}
            aria-describedby={!withValue && error ? `${id}-note-error` : undefined}
            className="w-full rounded-xl border border-line bg-surface px-3 py-2"
          />
        </Field>
        <button
          type="submit"
          disabled={create.isPending}
          className="min-h-11 self-start rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
        >
          Registrar
        </button>
      </form>
      {list.length > 0 && (
        <ul className="mt-4 border-t border-line-soft">
          {list.map((c) => (
            <CheckinRow key={c.id} checkin={c} unit={goal.unit} />
          ))}
        </ul>
      )}
    </section>
  )
}

function CheckinRow({ checkin: c, unit }: { checkin: GoalCheckin; unit: string | null }) {
  const [confirming, setConfirming] = useState(false)
  const remove = useDeleteCheckin()
  const toast = useToast()
  const amount = c.value === null ? null : [formatNumber(c.value), unit].filter(Boolean).join(' ')

  return (
    <li className="flex items-start gap-2 border-b border-line-soft py-2 last:border-b-0">
      <div className="min-w-0 flex-1 py-1.5">
        <p className="text-sm text-muted">
          {[shortDate(c.checked_on), amount].filter(Boolean).join(' · ')}
        </p>
        {c.note && <p className="mt-1 break-words whitespace-pre-line">{c.note}</p>}
      </div>
      {confirming ? (
        <div role="group" aria-label="Confirmar exclusão" className="flex shrink-0">
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="min-h-11 rounded-xl px-3 text-sm"
          >
            Manter
          </button>
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(c.id, {
                onError: () => toast.show('Não deu para excluir agora. Tente de novo.'),
              })
            }
            className="min-h-11 rounded-xl px-3 text-sm font-medium text-plum disabled:opacity-60"
          >
            Excluir
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          aria-label={`Excluir check-in de ${shortDate(c.checked_on)}`}
          className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
        >
          <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
        </button>
      )}
    </li>
  )
}

function DeleteGoal({
  goal,
  hasChildren,
  onClose,
}: {
  goal: GoalWithCheckins
  hasChildren: boolean
  onClose: () => void
}) {
  const [failed, setFailed] = useState(false)
  const remove = useDeleteGoal()
  const toast = useToast()
  const navigate = useNavigate()

  async function onDelete() {
    setFailed(false)
    try {
      await remove.mutateAsync(goal.id)
      toast.show('Meta excluída.')
      void navigate('/metas', { replace: true })
    } catch {
      setFailed(true)
    }
  }

  return (
    <Dialog title="Excluir meta" onClose={onClose}>
      <p>
        Excluir {goal.title}? Os check-ins vão junto.
        {hasChildren && ' As metas do mês continuam, sem a ligação com ela.'}
      </p>
      {failed && (
        <p role="alert" className="mt-3 text-sm text-plum">
          Não deu para excluir agora. Confira sua conexão e tente de novo.
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          data-autofocus
          onClick={onClose}
          className="min-h-11 rounded-xl px-4 text-sm"
        >
          Manter
        </button>
        <button
          type="button"
          onClick={() => void onDelete()}
          disabled={remove.isPending}
          className="min-h-11 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
        >
          {remove.isPending ? 'Excluindo…' : 'Excluir'}
        </button>
      </div>
    </Dialog>
  )
}
