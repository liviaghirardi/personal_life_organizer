import { ArrowDownRight, ArrowRight, ArrowUpRight, Pencil, Plus, X } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import { type ISODate, weekdayIndex } from '../../lib/dates'
import type { WorkoutExercise, WorkoutSet } from '../../lib/db'
import { useToast } from '../../ui/useToast'
import { ExerciseForm } from './ExerciseForm'
import {
  useCreateWorkoutSet,
  useDeleteWorkoutSet,
  useWorkoutExercises,
  useWorkoutSets,
} from './hooks'
import {
  compareSessions,
  exercisesOfDay,
  parseLoad,
  previousSession,
  sessionStats,
  setLabel,
  setsOfDay,
  shortDate,
  statsLabel,
  targetLabel,
  type Trend,
  WEEKDAY_NAMES,
  workoutRange,
} from './workout'

const card = 'rounded-card border border-line bg-surface'

const TREND_ICON: Record<Trend, typeof ArrowUpRight> = {
  subiu: ArrowUpRight,
  igual: ArrowRight,
  desceu: ArrowDownRight,
}

type Dialog = { exercise?: WorkoutExercise }

/** Treino: plano por dia da semana, séries de hoje e a semana passada. */
export function WorkoutSection({ today }: { today: ISODate }) {
  const todayIndex = weekdayIndex(today)
  const [weekday, setWeekday] = useState(todayIndex)
  const { from, to } = workoutRange(today)
  const exercises = useWorkoutExercises()
  const sets = useWorkoutSets(from, to)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const isToday = weekday === todayIndex
  const dayExercises = exercisesOfDay(exercises.data ?? [], weekday)

  return (
    <section aria-labelledby="treino-titulo" className={`${card} p-5`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="treino-titulo" className="font-display text-base font-semibold">
          Treino
        </h2>
        {exercises.data && (
          <button
            type="button"
            onClick={() => setDialog({})}
            className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Novo exercício
          </button>
        )}
      </div>

      <div
        role="group"
        aria-label="Dia da semana"
        className="relative mt-3 flex gap-1 overflow-x-auto"
      >
        {WEEKDAY_NAMES.map((name, i) => {
          const count = (exercises.data ?? []).filter((e) => e.weekday === i).length
          return (
            <button
              key={name}
              type="button"
              onClick={() => setWeekday(i)}
              aria-pressed={weekday === i}
              className="flex min-h-11 min-w-11 flex-col items-center justify-center rounded-xl px-2 text-sm hover:bg-porcelain aria-pressed:bg-plum aria-pressed:font-semibold aria-pressed:text-on-accent aria-pressed:hover:bg-plum"
            >
              <span className="sr-only">
                {`${name}${i === todayIndex ? ', hoje' : ''}${count ? `, ${count} ${count === 1 ? 'exercício' : 'exercícios'}` : ''}`}
              </span>
              <span aria-hidden="true">{name.slice(0, 3).toLowerCase()}</span>
              <span
                aria-hidden="true"
                className={`mt-0.5 size-1.5 rounded-full ${count ? 'bg-orchid' : 'bg-transparent'}`}
              />
            </button>
          )
        })}
      </div>

      {exercises.isError || sets.isError ? (
        <div className="mt-4 text-sm">
          <p>Não deu para carregar seu treino agora.</p>
          <button
            type="button"
            onClick={() => {
              if (exercises.isError) void exercises.refetch()
              if (sets.isError) void sets.refetch()
            }}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 hover:border-soft-lilac"
          >
            Tentar de novo
          </button>
        </div>
      ) : exercises.isPending || sets.isPending ? (
        <p className="mt-4 text-muted">Carregando…</p>
      ) : dayExercises.length === 0 ? (
        <div className="mt-4 text-sm text-muted">
          <p>
            {(exercises.data ?? []).length === 0
              ? 'Monte seu plano da semana: escolha o dia e adicione os exercícios. No dia do treino, você registra as séries e vê como foi na semana passada.'
              : `${WEEKDAY_NAMES[weekday]} é dia de descanso. Se treinar nesse dia, adicione os exercícios.`}
          </p>
          <button
            type="button"
            onClick={() => setDialog({})}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 text-plum hover:border-soft-lilac"
          >
            Adicionar exercício
          </button>
        </div>
      ) : (
        <>
          {!isToday && (
            <p className="mt-4 text-sm text-muted">
              Plano de {WEEKDAY_NAMES[weekday].toLowerCase()}. As séries são registradas no dia do
              treino.
            </p>
          )}
          <ul className="mt-2">
            {dayExercises.map((e) => (
              <ExerciseItem
                key={e.id}
                exercise={e}
                sets={sets.data ?? []}
                today={today}
                canLog={isToday}
                onEdit={() => setDialog({ exercise: e })}
              />
            ))}
          </ul>
        </>
      )}

      {dialog && (
        <ExerciseForm
          exercise={dialog.exercise}
          weekday={weekday}
          exercises={exercises.data ?? []}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  )
}

function ExerciseItem({
  exercise,
  sets,
  today,
  canLog,
  onEdit,
}: {
  exercise: WorkoutExercise
  sets: WorkoutSet[]
  today: ISODate
  canLog: boolean
  onEdit: () => void
}) {
  const todaySets = setsOfDay(sets, exercise, today)
  const before = previousSession(sets, exercise, today)
  const comparison = before ? compareSessions(sessionStats(todaySets), before.stats) : null
  const target = targetLabel(exercise)
  const remove = useDeleteWorkoutSet()
  const toast = useToast()
  const TrendIcon = comparison ? TREND_ICON[comparison.trend] : null

  return (
    <li
      aria-label={exercise.name}
      className="flex flex-col gap-2 border-b border-line-soft py-3 last:border-b-0"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{exercise.name}</p>
          {(target || exercise.notes) && (
            <p className="text-sm text-muted">
              {[target, exercise.notes].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Editar ${exercise.name}`}
          className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
        >
          <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
        </button>
      </div>

      <p className="text-sm text-muted">
        {before
          ? `Semana passada (${shortDate(before.day)}): ${statsLabel(before.stats)}`
          : 'Sem registro na semana passada.'}
      </p>

      {canLog && (
        <>
          {todaySets.length > 0 && (
            <ol aria-label={`Séries de hoje em ${exercise.name}`} className="flex flex-wrap gap-2">
              {todaySets.map((s, i) => (
                <li
                  key={s.id}
                  className="flex items-center gap-1 rounded-full bg-porcelain py-1 pr-1 pl-3 text-sm"
                >
                  <span>
                    {i + 1}ª: {setLabel(s)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      remove.mutate(s.id, {
                        onError: () => toast.show('Não deu para apagar a série agora.'),
                      })
                    }
                    aria-label={`Apagar ${i + 1}ª série de ${exercise.name}`}
                    className="flex size-8 items-center justify-center rounded-full text-muted hover:bg-surface"
                  >
                    <X size={14} strokeWidth={2} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ol>
          )}
          {comparison && TrendIcon && (
            <p
              className={`flex items-center gap-1.5 text-sm ${comparison.trend === 'subiu' ? 'text-success' : comparison.trend === 'desceu' ? 'text-plum' : 'text-muted'}`}
            >
              <TrendIcon size={16} strokeWidth={1.8} aria-hidden="true" />
              {comparison.text}
            </p>
          )}
          <SetForm
            exercise={exercise}
            today={today}
            // Sugere repetir a última série de hoje ou a primeira da semana passada.
            last={todaySets.at(-1) ?? before?.sets[0] ?? null}
          />
        </>
      )}
    </li>
  )
}

type Errors = Partial<Record<'reps' | 'load', string>>

function SetForm({
  exercise,
  today,
  last,
}: {
  exercise: WorkoutExercise
  today: ISODate
  last: WorkoutSet | null
}) {
  const id = useId()
  const [reps, setReps] = useState(() => (last ? String(last.reps) : ''))
  const [load, setLoad] = useState(() =>
    last?.load_kg ? String(last.load_kg).replace('.', ',') : '',
  )
  const [errors, setErrors] = useState<Errors>({})
  const create = useCreateWorkoutSet()
  const toast = useToast()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found: Errors = {}
    const repsValue = /^\d{1,4}$/.test(reps.trim()) ? Number(reps.trim()) : 0
    if (repsValue < 1 || repsValue > 1000) found.reps = 'Quantas repetições?'
    const loadValue = parseLoad(load)
    if (loadValue === undefined) found.load = 'Use um peso como 42,5, ou deixe em branco.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    try {
      await create.mutateAsync({
        exercise_id: exercise.id,
        exercise_name: exercise.name,
        done_on: today,
        reps: repsValue,
        load_kg: loadValue ?? null,
      })
    } catch {
      toast.show('Não deu para registrar a série agora. Tente de novo.')
    }
  }

  const input = 'min-h-11 w-full rounded-xl border border-line bg-surface px-3'
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label={`Registrar série de ${exercise.name}`}
      className="flex flex-wrap items-start gap-2"
    >
      <div className="flex w-28 flex-col gap-1">
        <label htmlFor={`${id}-reps`} className="text-xs text-muted">
          Repetições
        </label>
        <input
          id={`${id}-reps`}
          inputMode="numeric"
          value={reps}
          onChange={(e) => setReps(e.target.value)}
          maxLength={4}
          aria-invalid={errors.reps ? true : undefined}
          aria-describedby={errors.reps ? `${id}-reps-error` : undefined}
          className={input}
        />
        {errors.reps && (
          <p id={`${id}-reps-error`} className="text-xs text-plum">
            {errors.reps}
          </p>
        )}
      </div>
      <div className="flex w-32 flex-col gap-1">
        <label htmlFor={`${id}-load`} className="text-xs text-muted">
          Carga (kg)
        </label>
        <input
          id={`${id}-load`}
          inputMode="decimal"
          value={load}
          onChange={(e) => setLoad(e.target.value)}
          maxLength={8}
          placeholder="Sem carga"
          aria-invalid={errors.load ? true : undefined}
          aria-describedby={errors.load ? `${id}-load-error` : undefined}
          className={input}
        />
        {errors.load && (
          <p id={`${id}-load-error`} className="text-xs text-plum">
            {errors.load}
          </p>
        )}
      </div>
      <button
        type="submit"
        disabled={create.isPending}
        className="mt-5 flex min-h-11 items-center gap-1.5 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
      >
        <Plus size={16} strokeWidth={2} aria-hidden="true" />
        Registrar série
      </button>
    </form>
  )
}
