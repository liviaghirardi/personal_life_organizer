import { Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { addDays, type ISODate, startOfWeek, todayISO } from '../../lib/dates'
import type { Item } from '../../lib/db'
import { celebrate } from '../../ui/celebrate'
import { useToast } from '../../ui/useToast'
import { dayLabel, weekFromParam, weekTitle } from '../agenda/week'
import { useCompletions, useItems, useToggleCompletion, useUpdateItem } from '../items/hooks'
import { useItemEditor } from '../items/itemEditorContext'
import { describeRepeat, parseRRule } from '../items/recurrence'
import {
  buildHabitWeek,
  type HabitDay,
  type HabitRow,
  STREAK_LOOKBACK_DAYS,
  streakText,
} from './stats'

const card = 'rounded-card border border-line bg-surface'
const GRID =
  'grid grid-cols-7 items-center gap-1.5 md:grid-cols-[180px_repeat(7,minmax(0,1fr))_96px] md:gap-2'
const LETTERS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']

export function HabitsPage() {
  const [today] = useState(() => todayISO())
  const [params, setParams] = useSearchParams()
  const monday = weekFromParam(params.get('semana'), today)
  const sunday = addDays(monday, 6)
  // Busca o suficiente para a semana na tela e para contar a sequência.
  const range = useMemo(() => {
    const lookback = addDays(today, -STREAK_LOOKBACK_DAYS)
    return { from: monday < lookback ? monday : lookback, to: sunday > today ? sunday : today }
  }, [monday, sunday, today])
  const items = useItems()
  const completions = useCompletions(range)
  const openEditor = useItemEditor()

  const week = useMemo(
    () =>
      items.data && completions.data
        ? buildHabitWeek(items.data, completions.data, monday, today)
        : null,
    [items.data, completions.data, monday, today],
  )

  const thisWeek = startOfWeek(today) === monday
  function goTo(date: ISODate) {
    const target = startOfWeek(date)
    setParams(target === startOfWeek(today) ? {} : { semana: target })
  }
  const newHabit = () =>
    openEditor({ defaults: { kind: 'habito', rrule: 'FREQ=DAILY', date: today, area: 'saude' } })

  const navButton =
    'flex size-11 items-center justify-center rounded-xl border border-line bg-surface hover:bg-lavender-mist md:size-10'

  return (
    <section className="flex flex-col gap-5" aria-labelledby="habitos-titulo">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">Hábitos</p>
          <h1
            id="habitos-titulo"
            className="mt-1 font-display text-2xl leading-tight font-semibold md:text-3xl"
          >
            Pequenos passos, todos os dias
          </h1>
        </div>
        <button
          type="button"
          onClick={newHabit}
          className="flex min-h-11 items-center gap-2 rounded-xl bg-plum px-4 text-sm font-semibold text-on-accent hover:bg-deep-aubergine md:min-h-10"
        >
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          Novo hábito
        </button>
      </header>

      {items.isError || completions.isError ? (
        <div className={`${card} p-5`}>
          <p>Não deu para carregar seus hábitos agora.</p>
          <button
            type="button"
            onClick={() => {
              void items.refetch()
              void completions.refetch()
            }}
            className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </div>
      ) : !week ? (
        <p className="text-muted" role="status">
          Carregando seus hábitos…
        </p>
      ) : (
        <section className={`${card} p-5 md:px-6`} aria-labelledby="semana-habitos">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="semana-habitos" className="font-display text-base font-semibold">
                Hábitos da semana
              </h2>
              <p className="text-[12.5px] text-muted" aria-live="polite">
                {weekTitle(monday, Number(today.slice(0, 4)))}
                {week.percent !== null && ` · ${week.percent}% cumpridos, sem pressa`}
              </p>
            </div>
            <nav aria-label="Semanas" className="flex gap-1">
              <button
                type="button"
                aria-label="Semana anterior"
                onClick={() => goTo(addDays(monday, -7))}
                className={navButton}
              >
                <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => goTo(today)}
                aria-current={thisWeek ? 'date' : undefined}
                className="min-h-11 rounded-xl border border-line bg-surface px-3.5 text-[13px] font-medium hover:bg-lavender-mist md:min-h-10"
              >
                Hoje
              </button>
              <button
                type="button"
                aria-label="Próxima semana"
                onClick={() => goTo(addDays(monday, 7))}
                className={navButton}
              >
                <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </nav>
          </div>

          {week.rows.length === 0 ? (
            <div className="py-8 text-center">
              <p className="font-medium">Nenhum hábito por aqui ainda.</p>
              <p className="mt-1 text-sm text-muted">
                Beber água, ler 10 páginas, alongar… comece com um só.
              </p>
              <button
                type="button"
                onClick={newHabit}
                className="mt-4 min-h-11 rounded-xl border border-line px-4 text-sm font-medium text-plum hover:bg-lavender-mist"
              >
                Criar o primeiro hábito
              </button>
            </div>
          ) : (
            <>
              <div className={`${GRID} mt-4 text-xs text-muted`} aria-hidden="true">
                <span className="hidden md:block" />
                {LETTERS.map((l, i) => (
                  <span
                    key={i}
                    className={`text-center ${addDays(monday, i) === today ? 'font-semibold text-plum' : ''}`}
                  >
                    {l}
                  </span>
                ))}
                <span className="hidden text-right md:block">Sequência</span>
              </div>
              <ul>
                {week.rows.map((row) => (
                  <HabitRowView key={row.habit.id} row={row} today={today} />
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      <ArchivedHabits />
    </section>
  )
}

function HabitRowView({ row, today }: { row: HabitRow; today: ISODate }) {
  const openEditor = useItemEditor()
  const { habit } = row
  const streak = row.streak > 0 ? streakText(row.streak, row.streakUnit) : '–'
  const streakLabel =
    row.streak > 0 ? `Sequência: ${streakText(row.streak, row.streakUnit)}` : 'Sem sequência ainda'
  return (
    <li className={`${GRID} border-b border-line-soft py-2.5 last:border-b-0`}>
      <div className="col-span-7 flex items-baseline justify-between gap-2 md:col-span-1 md:block">
        <button
          type="button"
          onClick={() => openEditor({ item: habit })}
          className="text-left text-sm font-medium underline-offset-4 hover:underline"
        >
          {habit.title}
        </button>
        <span className="block text-xs text-muted">
          <span className="hidden md:inline">
            {describeRepeat(parseRRule(habit.rrule), habit.date)}
          </span>
          <span className="text-sage-ink-soft md:hidden" aria-hidden="true">
            {row.streak > 0 && streak}
          </span>
        </span>
      </div>
      {row.days.map((day, i) => (
        <DayCell key={day.date} habit={habit} day={day} index={i} isToday={day.date === today} />
      ))}
      <span className="hidden text-right text-[13px] font-medium text-sage-ink-soft md:block">
        <span aria-hidden="true">{streak}</span>
      </span>
      <span className="sr-only">
        {streakLabel}. Esta semana: {row.weekDone} de {row.weekTotal}.
      </span>
    </li>
  )
}

function DayCell({
  habit,
  day,
  index,
  isToday,
}: {
  habit: Item
  day: HabitDay
  index: number
  isToday: boolean
}) {
  const toggle = useToggleCompletion()
  const toast = useToast()
  const ring = isToday ? 'ring-2 ring-orchid/60 ring-offset-1' : ''

  if (!day.scheduled) {
    return (
      <span aria-hidden="true" className="flex h-9 items-center justify-center md:h-8">
        <span className="size-1 rounded-full bg-line" />
      </span>
    )
  }

  const label = `${habit.title}, ${dayLabel(day.date, index)}${isToday ? ' (hoje)' : ''}`
  if (day.future) {
    return (
      <span
        role="img"
        aria-label={`${label}: ainda não chegou`}
        className={`h-9 rounded-lg border border-dashed border-line bg-porcelain md:h-8 ${ring}`}
      />
    )
  }

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={day.done}
      aria-label={label}
      onClick={(e) => {
        if (!day.done) celebrate(e.currentTarget)
        toggle.mutate(
          { itemId: habit.id, occurrenceDate: day.date, done: !day.done },
          { onError: () => toast.show('Não deu para salvar agora. Tente de novo.') },
        )
      }}
      className={`flex h-9 items-center justify-center rounded-lg border transition-colors md:h-8 ${ring} ${
        day.done
          ? 'border-sage-strong bg-sage text-sage-ink-soft'
          : 'border-line bg-surface hover:bg-sage-wash-soft'
      }`}
    >
      {day.done && <Check size={15} strokeWidth={2.4} aria-hidden="true" />}
    </button>
  )
}

function ArchivedHabits() {
  const all = useItems({ includeArchived: true })
  const update = useUpdateItem()
  const toast = useToast()
  const archived = (all.data ?? []).filter((i) => i.kind === 'habito' && i.archived_at)
  if (archived.length === 0) return null
  return (
    <details className={`${card} group p-5`}>
      <summary className="cursor-pointer font-display text-[15px] font-semibold">
        Arquivados ({archived.length})
      </summary>
      <p className="mt-1 text-sm text-muted">O histórico fica guardado. Reative quando quiser.</p>
      <ul className="mt-2">
        {archived.map((habit) => (
          <li
            key={habit.id}
            className="flex min-h-12 items-center justify-between gap-3 border-b border-line-soft last:border-b-0"
          >
            <span className="text-sm">{habit.title}</span>
            <button
              type="button"
              onClick={() =>
                update.mutate(
                  { id: habit.id, changes: { archived_at: null } },
                  {
                    onSuccess: () => toast.show(`${habit.title} voltou para a semana.`),
                    onError: () => toast.show('Não deu para reativar agora. Tente de novo.'),
                  },
                )
              }
              aria-label={`Reativar ${habit.title}`}
              className="min-h-11 rounded-xl px-3 text-sm font-medium text-plum hover:bg-lavender-mist"
            >
              Reativar
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}
