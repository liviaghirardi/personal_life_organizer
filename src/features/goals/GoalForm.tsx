import { type FormEvent, useId, useState } from 'react'
import type { GoalPeriod, GoalSource, ItemArea } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import type { MonthKey } from '../finance/finance'
import { AREA_LABELS, AREAS } from '../items/areas'
import { useItems } from '../items/hooks'
import { FormActions, ServerError } from '../library/bits'
import { Field, field } from '../studies/Field'
import {
  formatNumber,
  type GoalWithCheckins,
  monthName,
  monthsOf,
  needsTarget,
  nextPosition,
  parseNumber,
  SOURCE_LABELS,
  sourcesFor,
  yearGoals,
} from './goals'
import { useCreateGoal, useFinancialProgress, useUpdateGoal } from './hooks'

type Errors = Partial<Record<'title' | 'target' | 'habit' | 'financial', string>>

const plain = (n: number) => formatNumber(n).replaceAll('.', '')

/** Criar ou editar uma meta do ano ou do mês. */
export function GoalForm({
  goal,
  goals,
  period: newPeriod = 'ano',
  month: initialMonth,
  parent,
  onClose,
}: {
  goal?: GoalWithCheckins
  /** Todas as metas do ano, para a posição e a lista de metas do ano. */
  goals: GoalWithCheckins[]
  period?: GoalPeriod
  /** Mês da tela; dá também o ano da meta. */
  month: MonthKey
  /** Meta do ano que está sendo dividida: a do mês começa parecida com ela. */
  parent?: GoalWithCheckins
  onClose: () => void
}) {
  const id = useId()
  const period = goal?.period ?? newPeriod
  const base = goal ?? (parent && parent.source !== 'financeiro' ? parent : undefined)
  const [title, setTitle] = useState(goal?.title ?? '')
  const [description, setDescription] = useState(goal?.description ?? '')
  const [area, setArea] = useState<ItemArea>(goal?.area ?? parent?.area ?? 'metas')
  const [month, setMonth] = useState(goal?.period_start.slice(0, 7) ?? initialMonth)
  const [parentId, setParentId] = useState(goal?.parent_id ?? parent?.id ?? '')
  const [source, setSource] = useState<GoalSource>(base?.source ?? 'manual')
  const [target, setTarget] = useState(goal?.target_value ? plain(goal.target_value) : '')
  const [unit, setUnit] = useState((base?.source === 'manual' && base.unit) || '')
  const [habitId, setHabitId] = useState(base?.habit_item_id ?? '')
  const [financialId, setFinancialId] = useState(goal?.financial_goal_id ?? '')
  const [errors, setErrors] = useState<Errors>({})
  const [failed, setFailed] = useState(false)
  const items = useItems()
  const finances = useFinancialProgress(source === 'financeiro')
  const create = useCreateGoal()
  const update = useUpdateGoal()
  const toast = useToast()

  const habits = (items.data ?? []).filter((i) => i.kind === 'habito')
  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const value = target.trim() ? parseNumber(target) : null
    const whole = needsTarget(source)
    const found: Errors = {}
    if (!title.trim()) found.title = 'Qual é a meta?'
    if (source === 'habito' && !habitId) found.habit = 'Escolha o hábito.'
    if (source === 'financeiro' && !financialId) found.financial = 'Escolha a meta do Financeiro.'
    if (source !== 'financeiro') {
      if (whole && (!value || !Number.isInteger(value)))
        found.target = 'Use um número inteiro, como 12.'
      else if (target.trim() && !value) found.target = 'Use um número maior que zero, como 40.'
    }
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setFailed(false)
    const targetValue = source === 'financeiro' ? null : value
    const values = {
      title: title.trim(),
      description: description.trim() || null,
      area,
      period_start: period === 'ano' ? `${month.slice(0, 4)}-01-01` : `${month}-01`,
      parent_id: period === 'mes' ? parentId || null : null,
      source,
      target_value: targetValue,
      unit:
        source === 'leitura'
          ? 'livros'
          : source === 'manual' && targetValue
            ? unit.trim() || null
            : null,
      habit_item_id: source === 'habito' ? habitId : null,
      financial_goal_id: source === 'financeiro' ? financialId : null,
      // A marca de "alcançada" é só das metas de sim ou não.
      achieved_on: source === 'manual' && !targetValue ? (goal?.achieved_on ?? null) : null,
    }
    try {
      if (goal) await update.mutateAsync({ id: goal.id, changes: values })
      else await create.mutateAsync({ ...values, period, position: nextPosition(goals) })
      toast.show(goal ? 'Meta atualizada.' : 'Meta criada.')
      onClose()
    } catch {
      setFailed(true)
    }
  }

  const heading = goal
    ? 'Editar meta'
    : period === 'ano'
      ? `Nova meta de ${month.slice(0, 4)}`
      : 'Nova meta do mês'

  return (
    <Dialog title={heading} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field id={`${id}-title`} label="Meta" error={errors.title}>
          <input
            {...a11y('title')}
            data-autofocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            placeholder={period === 'ano' ? 'Ex.: Conseguir um estágio' : 'Ex.: Estudar 40 horas'}
            className={field}
          />
        </Field>

        {period === 'mes' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id={`${id}-month`} label="Mês">
              <select
                id={`${id}-month`}
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className={field}
              >
                {monthsOf(month).map((m) => (
                  <option key={m} value={m}>
                    {monthName(m)}
                  </option>
                ))}
              </select>
            </Field>
            <Field id={`${id}-parent`} label="Faz parte de" optional>
              <select
                id={`${id}-parent`}
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className={field}
              >
                <option value="">Nenhuma meta do ano</option>
                {yearGoals(goals).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}

        <Field id={`${id}-source`} label="Quem acompanha o progresso">
          <select
            id={`${id}-source`}
            value={source}
            onChange={(e) => setSource(e.target.value as GoalSource)}
            className={field}
          >
            {sourcesFor(period).map((s) => (
              <option key={s} value={s}>
                {SOURCE_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>

        {source === 'habito' && (
          <Field id={`${id}-habit`} label="Hábito" error={errors.habit}>
            <select
              {...a11y('habit')}
              value={habitId}
              onChange={(e) => setHabitId(e.target.value)}
              className={field}
            >
              <option value="">Escolha um hábito</option>
              {habitId && !habits.some((h) => h.id === habitId) && (
                <option value={habitId}>Hábito arquivado</option>
              )}
              {habits.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.title}
                </option>
              ))}
            </select>
          </Field>
        )}

        {source === 'financeiro' &&
          (finances.locked ? (
            <p id={`${id}-financial`} tabIndex={-1} className="text-sm text-muted">
              Abra o Financeiro com seu PIN para escolher a meta.
              {errors.financial && <span className="block text-plum">{errors.financial}</span>}
            </p>
          ) : (
            <Field id={`${id}-financial`} label="Meta do Financeiro" error={errors.financial}>
              <select
                {...a11y('financial')}
                value={financialId}
                onChange={(e) => setFinancialId(e.target.value)}
                className={field}
              >
                <option value="">Escolha uma meta</option>
                {financialId && !finances.data?.some((p) => p.goal.id === financialId) && (
                  <option value={financialId}>Meta atual</option>
                )}
                {finances.data?.map((p) => (
                  <option key={p.goal.id} value={p.goal.id}>
                    {p.goal.name}
                  </option>
                ))}
              </select>
            </Field>
          ))}

        {source !== 'financeiro' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              id={`${id}-target`}
              label={
                source === 'habito'
                  ? 'Quantas vezes'
                  : source === 'leitura'
                    ? 'Quantos livros'
                    : 'Quanto quer alcançar'
              }
              optional={source === 'manual'}
              error={errors.target}
            >
              <input
                {...a11y('target')}
                inputMode="decimal"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                maxLength={12}
                className={field}
              />
            </Field>
            {source === 'manual' && (
              <Field id={`${id}-unit`} label="Unidade" optional>
                <input
                  id={`${id}-unit`}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  maxLength={30}
                  placeholder="Ex.: horas, km"
                  className={field}
                />
              </Field>
            )}
          </div>
        )}
        {source === 'manual' && (
          <p className="-mt-2 text-sm text-muted">
            Sem número, é uma meta de sim ou não: você marca quando chegar lá.
          </p>
        )}

        <Field id={`${id}-area`} label="Área">
          <select
            id={`${id}-area`}
            value={area}
            onChange={(e) => setArea(e.target.value as ItemArea)}
            className={field}
          >
            {AREAS.map((a) => (
              <option key={a} value={a}>
                {AREA_LABELS[a]}
              </option>
            ))}
          </select>
        </Field>
        <Field id={`${id}-description`} label="Por que ela importa" optional>
          <textarea
            id={`${id}-description`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            maxLength={5000}
            className="w-full rounded-xl border border-line bg-surface px-3 py-2"
          />
        </Field>
        <ServerError show={failed} />
        <FormActions saving={create.isPending || update.isPending} onClose={onClose} />
      </form>
    </Dialog>
  )
}
