import { Check, Droplet, Minus, Pencil, Plus, ShoppingBasket } from 'lucide-react'
import { useState } from 'react'
import { todayISO } from '../../lib/dates'
import type { Meal } from '../../lib/db'
import { useToast } from '../../ui/useToast'
import {
  type DayMeal,
  formatTime,
  formatWater,
  type HistoryDay,
  mealsOfDay,
  waterSettings,
  weekBounds,
  weekHistory,
  weekSummary,
} from './diet'
import {
  useAddWater,
  useDietSettings,
  useMealChecks,
  useMeals,
  useToggleMeal,
  useWaterDays,
} from './hooks'
import { NeedsConnection } from '../../ui/NeedsConnection'
import { PinGate } from '../pin/PinGate'
import { DoctorsSection } from './DoctorsSection'
import { IngredientsForm } from '../shopping/IngredientsForm'
import { MealForm } from './MealForm'
import { SkincareSection } from './SkincareSection'
import { WaterGoalForm } from './WaterGoalForm'
import { WorkoutSection } from './WorkoutSection'

const card = 'rounded-card border border-line bg-surface'

type Dialog = { kind: 'meal'; meal?: Meal } | { kind: 'water' } | { kind: 'shopping'; meal: Meal }

/** Saúde e autocuidado: dieta (refeições e água), treino, skincare e médicos. */
export function HealthPage() {
  const [today] = useState(() => todayISO())
  const { from, to } = weekBounds(today)
  const meals = useMeals()
  const settings = useDietSettings()
  const checks = useMealChecks(from, to)
  const water = useWaterDays(from, to)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const close = () => setDialog(null)

  const queries = [meals, settings, checks, water]
  const loading = queries.some((q) => q.isPending)
  const failed = queries.some((q) => q.isError)
  const { goalMl, glassMl } = waterSettings(settings.data)
  const day = mealsOfDay(meals.data ?? [], checks.data ?? [], today)
  const todayWater = (water.data ?? []).find((w) => w.day === today)?.ml ?? 0
  const history = weekHistory(meals.data ?? [], checks.data ?? [], water.data ?? [], today, goalMl)

  return (
    <section aria-labelledby="saude-titulo" className="flex flex-col gap-6">
      <header>
        <p className="text-sm text-muted">Saúde e autocuidado</p>
        <h1
          id="saude-titulo"
          className="mt-1 font-display text-2xl leading-tight font-semibold md:text-3xl"
        >
          Cuidar de você, um dia de cada vez
        </h1>
      </header>

      {failed ? (
        <div className={`${card} p-5`}>
          <p>Não deu para carregar sua dieta agora.</p>
          <button
            type="button"
            onClick={() => {
              for (const q of queries) if (q.isError) void q.refetch()
            }}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 text-sm hover:border-soft-lilac"
          >
            Tentar de novo
          </button>
        </div>
      ) : loading ? (
        <p className="text-muted">Carregando…</p>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[3fr_2fr]">
          <MealsSection
            day={day}
            today={today}
            onNew={() => setDialog({ kind: 'meal' })}
            onEdit={(meal) => setDialog({ kind: 'meal', meal })}
            onShop={(meal) => setDialog({ kind: 'shopping', meal })}
          />
          <WaterSection
            ml={todayWater}
            goalMl={goalMl}
            glassMl={glassMl}
            today={today}
            onSettings={() => setDialog({ kind: 'water' })}
          />
          <div className="lg:col-span-2">
            <WeekSection history={history} />
          </div>
        </div>
      )}

      <WorkoutSection today={today} />
      <SkincareSection today={today} />
      <PinGate title="Médicos" level={2}>
        <NeedsConnection title="Médicos" level={2} queryKey={['doctors']}>
          <DoctorsSection today={today} />
        </NeedsConnection>
      </PinGate>

      {dialog?.kind === 'meal' && <MealForm meal={dialog.meal} onClose={close} />}
      {dialog?.kind === 'shopping' && <IngredientsForm meal={dialog.meal} onClose={close} />}
      {dialog?.kind === 'water' && (
        <WaterGoalForm goalMl={goalMl} glassMl={glassMl} onClose={close} />
      )}
    </section>
  )
}

function MealsSection({
  day,
  today,
  onNew,
  onEdit,
  onShop,
}: {
  day: DayMeal[]
  today: string
  onNew: () => void
  onEdit: (meal: Meal) => void
  onShop: (meal: Meal) => void
}) {
  const toggle = useToggleMeal()
  const toast = useToast()
  const done = day.filter((d) => d.done).length

  function onToggle(d: DayMeal) {
    toggle.mutate(
      { mealId: d.meal.id, day: today, done: !d.done },
      { onError: () => toast.show('Não deu para marcar agora. Tente de novo.') },
    )
  }

  return (
    <section aria-labelledby="refeicoes-titulo" className={`${card} p-5`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="refeicoes-titulo" className="font-display text-base font-semibold">
            Refeições de hoje
          </h2>
          {day.length > 0 && (
            <p className="text-sm text-muted" aria-live="polite">
              {done} de {day.length} {day.length === 1 ? 'feita' : 'feitas'}
            </p>
          )}
        </div>
        {day.length > 0 && (
          <button
            type="button"
            onClick={onNew}
            className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Nova refeição
          </button>
        )}
      </div>

      {day.length === 0 ? (
        <div className="mt-3 text-sm text-muted">
          <p>
            Monte seu plano com os horários das refeições, como café da manhã, almoço e lanche. Todo
            dia você marca o que já fez.
          </p>
          <button
            type="button"
            onClick={onNew}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 text-plum hover:border-soft-lilac"
          >
            Montar o plano
          </button>
        </div>
      ) : (
        <ul className="mt-2">
          {day.map((d) => (
            <li
              key={d.meal.id}
              className="flex items-center gap-3 border-b border-line-soft py-2 last:border-b-0"
            >
              <label className="flex min-h-12 flex-1 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={d.done}
                  onChange={() => onToggle(d)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="flex size-6 shrink-0 items-center justify-center rounded-full border border-line peer-checked:border-plum peer-checked:bg-plum peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-plum"
                >
                  {d.done && <Check size={14} strokeWidth={2.5} className="text-on-accent" />}
                </span>
                <span aria-hidden="true" className="w-12 shrink-0 text-sm text-muted tabular-nums">
                  {formatTime(d.meal.at_time)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block ${d.done ? 'text-muted line-through' : ''}`}>
                    {d.meal.name}
                    <span className="sr-only">, às {formatTime(d.meal.at_time)}</span>
                  </span>
                  {d.meal.notes && (
                    <span className="block truncate text-sm text-muted">{d.meal.notes}</span>
                  )}
                </span>
              </label>
              {d.meal.notes && (
                <button
                  type="button"
                  onClick={() => onShop(d.meal)}
                  aria-label={`Pôr ingredientes de ${d.meal.name} na lista de compras`}
                  className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
                >
                  <ShoppingBasket size={16} strokeWidth={1.6} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onEdit(d.meal)}
                aria-label={`Editar ${d.meal.name}`}
                className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
              >
                <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function WaterSection({
  ml,
  goalMl,
  glassMl,
  today,
  onSettings,
}: {
  ml: number
  goalMl: number
  glassMl: number
  today: string
  onSettings: () => void
}) {
  const add = useAddWater()
  const toast = useToast()
  const percent = Math.min(Math.round((ml / goalMl) * 100), 100)
  const reached = ml >= goalMl

  function change(deltaMl: number) {
    add.mutate(
      { day: today, deltaMl, goalMl },
      { onError: () => toast.show('Não deu para registrar a água agora. Tente de novo.') },
    )
  }

  return (
    <section aria-labelledby="agua-titulo" className={`${card} flex flex-col gap-3 p-5`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="agua-titulo" className="font-display text-base font-semibold">
          Água
        </h2>
        <button
          type="button"
          onClick={onSettings}
          className="min-h-11 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
        >
          Ajustar meta
        </button>
      </div>
      <p aria-live="polite">
        <span className="font-display text-2xl font-semibold">{formatWater(ml)}</span>
        <span className="text-muted"> de {formatWater(goalMl)}</span>
      </p>
      <div
        role="progressbar"
        aria-label="Água de hoje"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2 overflow-hidden rounded-full bg-lavender-mist"
      >
        <div
          className={`h-full rounded-full ${reached ? 'bg-success' : 'bg-orchid'}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="text-sm text-muted">
        {reached
          ? 'Meta do dia batida. Seu corpo agradece!'
          : `Faltam ${formatWater(goalMl - ml)}, uns ${Math.ceil((goalMl - ml) / glassMl)} ${Math.ceil((goalMl - ml) / glassMl) === 1 ? 'copo' : 'copos'}.`}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => change(glassMl)}
          className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine"
        >
          <Droplet size={16} strokeWidth={1.8} aria-hidden="true" />+ 1 copo ({glassMl} ml)
        </button>
        <button
          type="button"
          onClick={() => change(-glassMl)}
          disabled={ml === 0}
          aria-label="Tirar 1 copo"
          className="flex size-11 items-center justify-center rounded-xl border border-line hover:border-soft-lilac disabled:opacity-50"
        >
          <Minus size={16} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    </section>
  )
}

function WeekSection({ history }: { history: HistoryDay[] }) {
  const summary = weekSummary(history)
  return (
    <section aria-labelledby="semana-titulo" className={`${card} p-5`}>
      <h2 id="semana-titulo" className="font-display text-base font-semibold">
        Esta semana
      </h2>
      <p className="mt-1 text-sm text-muted">
        Água na meta em {summary.waterGoalDays} de {summary.days}{' '}
        {summary.days === 1 ? 'dia' : 'dias'}
        {summary.mealsPlanned > 0 &&
          ` · ${summary.mealsDone} de ${summary.mealsPlanned} refeições feitas`}
      </p>
      <ol className="mt-3 grid grid-cols-7 gap-1.5 sm:gap-2">
        {history.map((d) => {
          const waterPercent = Math.min(Math.round((d.waterMl / d.waterGoalMl) * 100), 100)
          return (
            <li
              key={d.day}
              aria-label={
                d.future
                  ? `${d.label}, ainda não chegou`
                  : `${d.label}: ${d.mealsDone} de ${d.mealsPlanned} refeições, ${formatWater(d.waterMl)} de água`
              }
              className={`flex flex-col items-center gap-1.5 rounded-xl px-1 py-2 text-center ${d.future ? '' : 'bg-porcelain'}`}
            >
              <span className="text-xs font-medium text-muted uppercase">{d.label}</span>
              <span className="text-sm tabular-nums" aria-hidden="true">
                {d.future || d.mealsPlanned === 0 ? '—' : `${d.mealsDone}/${d.mealsPlanned}`}
              </span>
              <span
                aria-hidden="true"
                className="relative h-12 w-3 overflow-hidden rounded-full bg-lavender-mist"
              >
                <span
                  className={`absolute inset-x-0 bottom-0 rounded-full ${d.waterMl >= d.waterGoalMl ? 'bg-success' : 'bg-orchid'}`}
                  style={{ height: `${d.future ? 0 : waterPercent}%` }}
                />
              </span>
              <span className="text-xs text-muted tabular-nums" aria-hidden="true">
                {d.future ? '' : formatWater(d.waterMl)}
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
